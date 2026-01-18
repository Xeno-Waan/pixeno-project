from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic_settings import BaseSettings
import cv2
import numpy as np
from io import BytesIO
import starlette.responses as responses
import uvicorn
import logging
from typing import List
import imghdr

# ========== CONFIGURATION ==========
class Settings(BaseSettings):
    """Configuration from environment variables"""
    # Server
    host: str = "127.0.0.1"
    port: int = 8000
    
    # Security & Limits
    max_file_size_mb: int = 10  # Max 10MB
    allowed_extensions: List[str] = ["png", "jpg", "jpeg", "bmp", "tiff"]
    
    # CORS - JANGAN gunakan "*" di production!
    cors_origins: List[str] = ["*"]
    
    # Processing
    default_scale_factor: int = 2
    max_scale_factor: int = 4
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"

# Load settings
settings = Settings()
MAX_FILE_SIZE = settings.max_file_size_mb * 1024 * 1024
ALLOWED_EXTENSIONS = set(settings.allowed_extensions)

# ========== APP SETUP ==========
app = FastAPI(
    title="Image Enhancement API",
    description="API untuk meningkatkan kualitas gambar",
    version="1.0.0"
)

# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

# Logger setup
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ========== HELPER FUNCTIONS ==========
async def validate_image_file(file: UploadFile) -> bytes:
    """
    Validasi file upload dengan berbagai checks
    """
    # Check 1: File name exists
    if not file.filename or file.filename.strip() == "":
        raise HTTPException(
            status_code=400,
            detail="Nama file tidak valid"
        )
    
    # Check 2: File extension
    file_extension = file.filename.split('.')[-1].lower() if '.' in file.filename else ""
    if file_extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Format file tidak didukung. Format yang didukung: {', '.join(ALLOWED_EXTENSIONS)}"
        )
    
    # Check 3: File size
    contents = await file.read()
    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail=f"File terlalu besar. Maksimal {settings.max_file_size_mb}MB"
        )
    
    # Check 4: Valid image content
    if not file_extension or not imghdr.what(None, contents):
        # Fallback check menggunakan OpenCV
        nparr = np.frombuffer(contents, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if img is None:
            raise HTTPException(
                status_code=400,
                detail="File bukan gambar yang valid"
            )
    
    # Reset file pointer untuk diproses ulang
    await file.seek(0)
    return contents

def process_image_super_resolution(
    img: np.ndarray, 
    scale_factor: int = None
) -> np.ndarray:
    """
    Process image dengan super resolution
    """
    if scale_factor is None:
        scale_factor = settings.default_scale_factor
    
    # Validate scale factor
    if scale_factor < 1:
        scale_factor = 1
    elif scale_factor > settings.max_scale_factor:
        scale_factor = settings.max_scale_factor
    
    # Get original dimensions
    height, width = img.shape[:2]
    
    # Calculate new dimensions
    new_width = width * scale_factor
    new_height = height * scale_factor
    
    # Pilih interpolasi berdasarkan skala
    if scale_factor <= 2:
        interpolation = cv2.INTER_LANCZOS4  # Kualitas tinggi untuk 2x
    elif scale_factor <= 3:
        interpolation = cv2.INTER_CUBIC     # Balance untuk 3x
    else:
        interpolation = cv2.INTER_CUBIC     # Default untuk >3x
    
    # Resize image
    hd_img = cv2.resize(
        img, 
        (new_width, new_height), 
        interpolation=interpolation
    )
    
    logger.info(f"Processed image: {width}x{height} -> {new_width}x{new_height} (scale: {scale_factor}x)")
    
    return hd_img

# ========== ROUTES ==========
@app.get("/")
async def root():
    """Health check endpoint"""
    return {
        "status": "online",
        "service": "Image Enhancement API",
        "version": "1.0.0",
        "limits": {
            "max_file_size_mb": settings.max_file_size_mb,
            "allowed_extensions": settings.allowed_extensions,
            "max_scale_factor": settings.max_scale_factor
        }
    }

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "healthy", "timestamp": __import__("datetime").datetime.now().isoformat()}

@app.post("/enchant")
async def enchant_image(
    file: UploadFile = File(...),
    scale: int = None
):
    """
    Endpoint utama untuk meningkatkan kualitas gambar
    
    Parameters:
    - file: Gambar yang akan diproses
    - scale: Faktor skala (default: 2, max: 4)
    """
    try:
        # Log request
        logger.info(f"Processing request: {file.filename}, size: {file.size}, scale: {scale}")
        
        # 1. Validasi file
        contents = await validate_image_file(file)
        
        # 2. Decode image
        nparr = np.frombuffer(contents, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if img is None:
            raise HTTPException(
                status_code=400,
                detail="Gagal membaca gambar. Pastikan file gambar valid."
            )
        
        # 3. Validasi dimensi gambar
        height, width = img.shape[:2]
        if height == 0 or width == 0:
            raise HTTPException(
                status_code=400,
                detail="Dimensi gambar tidak valid"
            )
        
        if height > 10000 or width > 10000:
            raise HTTPException(
                status_code=400,
                detail="Gambar terlalu besar. Maksimal 10000x10000 piksel"
            )
        
        # 4. Process image
        hd_img = process_image_super_resolution(img, scale)
        
        # 5. Encode dan return hasil
        _, buffer = cv2.imencode(".png", hd_img)
        
        return responses.StreamingResponse(
            BytesIO(buffer.tobytes()),
            media_type="image/png",
            headers={
                "X-Original-Size": f"{width}x{height}",
                "X-Processed-Size": f"{hd_img.shape[1]}x{hd_img.shape[0]}",
                "X-Scale-Factor": f"{scale if scale else settings.default_scale_factor}x"
            }
        )
        
    except HTTPException as http_exc:
        # Re-raise HTTP exceptions
        raise http_exc
        
    except ValueError as ve:
        # Handle value errors (misal: scale bukan integer)
        logger.error(f"Value error: {str(ve)}")
        raise HTTPException(
            status_code=400,
            detail=f"Parameter tidak valid: {str(ve)}"
        )
        
    except Exception as e:
        # Catch all other exceptions
        logger.error(f"Unexpected error processing {file.filename}: {str(e)}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail="Terjadi kesalahan internal saat memproses gambar"
        )

# ========== ERROR HANDLERS ==========
@app.exception_handler(HTTPException)
async def http_exception_handler(request, exc):
    """Custom handler untuk HTTP exceptions"""
    logger.warning(f"HTTP {exc.status_code}: {exc.detail}")
    return responses.JSONResponse(
        status_code=exc.status_code,
        content={
            "error": True,
            "code": exc.status_code,
            "message": exc.detail
        }
    )

# ========== MAIN ==========
if __name__ == "__main__":
    logger.info(f"Starting server on {settings.host}:{settings.port}")
    logger.info(f"Max file size: {settings.max_file_size_mb}MB")
    logger.info(f"Allowed extensions: {', '.join(settings.allowed_extensions)}")
    
    uvicorn.run(
        app,
        host=settings.host,
        port=settings.port,
        log_level="info"
    )