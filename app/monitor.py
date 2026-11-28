import time
import requests
from datetime import datetime, timezone
from .database import SessionLocal
from .models import Service, ServiceCheck

def check_service(service_id: int):
    with SessionLocal() as db:
        service = db.get(Service, service_id)
        if not service:
            return
        start = time.perf_counter()
        status, latency = "DOWN", None
        try:
            response = requests.get(service.url, timeout=5, headers={"User-Agent": "PulseWatch/2.0"})
            latency = round(time.perf_counter() - start, 4)
            status = "UP" if 200 <= response.status_code < 400 else "DOWN"
            response.close()
        except requests.RequestException:
            pass
        # Re-read after the network request in case the monitor was removed meanwhile.
        db.expire_all()
        service = db.get(Service, service_id)
        if not service:
            return
        service.status = status
        service.response_time = latency
        db.add(ServiceCheck(service_id=service_id, status=status, response_time=latency,
                            checked_at=datetime.now(timezone.utc).isoformat()))
        db.commit()
