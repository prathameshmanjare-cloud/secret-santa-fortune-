from fastapi import APIRouter

from app.websockets.chat import router as ws_router

router = APIRouter()
router.include_router(ws_router)
