from pathlib import Path
from datetime import datetime, timezone
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from apscheduler.schedulers.background import BackgroundScheduler
from .database import engine, SessionLocal
from .models import Base, Service, ServiceCheck
from .schemas import ServiceCreate
from .monitor import check_service

ROOT = Path(__file__).resolve().parent.parent
scheduler = BackgroundScheduler(timezone="UTC")

def schedule_service(service_id):
    scheduler.add_job(check_service, "interval", seconds=30, id=f"service_{service_id}",
                      replace_existing=True, args=[service_id], max_instances=1, coalesce=True)

@asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        for service in db.query(Service).all():
            schedule_service(service.id)
    scheduler.start()
    yield
    scheduler.shutdown(wait=False)

app = FastAPI(title="PulseWatch Monitoring Platform", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")

def get_db():
    with SessionLocal() as db:
        yield db

@app.get("/")
def dashboard():
    return FileResponse(ROOT / "static" / "dashboard.html")

@app.post("/services", status_code=201)
def add_service(service: ServiceCreate, db: Session = Depends(get_db)):
    url = str(service.url)
    if db.query(Service).filter(Service.url == url).first():
        raise HTTPException(409, "This URL is already being monitored.")
    item = Service(name=service.name, url=url, status="UNKNOWN", response_time=None)
    db.add(item)
    db.commit()
    db.refresh(item)
    schedule_service(item.id)
    return item

@app.get("/services")
def list_services(db: Session = Depends(get_db)):
    return db.query(Service).order_by(Service.id).all()

@app.post("/services/{service_id}/check")
def run_check(service_id: int, db: Session = Depends(get_db)):
    if not db.get(Service, service_id):
        raise HTTPException(404, "Service not found.")
    check_service(service_id)
    db.expire_all()
    return db.get(Service, service_id)

@app.delete("/services/{service_id}")
def delete_service(service_id: int, db: Session = Depends(get_db)):
    service = db.get(Service, service_id)
    if not service:
        raise HTTPException(404, "Service not found.")
    if scheduler.get_job(f"service_{service_id}"):
        scheduler.remove_job(f"service_{service_id}")
    db.query(ServiceCheck).filter(ServiceCheck.service_id == service_id).delete()
    db.delete(service)
    db.commit()
    return {"message": "Monitor removed."}

@app.get("/services/{service_id}/history")
def history(service_id: int, limit: int = Query(120, ge=1, le=500), db: Session = Depends(get_db)):
    if not db.get(Service, service_id):
        raise HTTPException(404, "Service not found.")
    checks = db.query(ServiceCheck).filter(ServiceCheck.service_id == service_id).order_by(ServiceCheck.id.desc()).limit(limit).all()
    return list(reversed(checks))
