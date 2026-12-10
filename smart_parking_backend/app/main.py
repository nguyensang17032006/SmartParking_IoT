from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.routes.face_routes import router as face_router
from app.services.face_quality_service import preload_face_parsing_model


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        preload_face_parsing_model()
    except Exception:
        pass
    yield


app = FastAPI(title="SmartParking Face Recognition API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(face_router)