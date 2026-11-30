# Launch all QISSA Restaurant backend services, admin portal, and frontends locally
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

$Processes = @(
    @{ Name = "auth-service (8001)"; Dir = "$Root\backend\auth-service"; Cmd = "$Root\backend\auth-service\.venv\Scripts\python.exe"; Args = "-m uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload" },
    @{ Name = "user-service (8002)"; Dir = "$Root\backend\user-service"; Cmd = "$Root\backend\user-service\.venv\Scripts\python.exe"; Args = "-m uvicorn app.main:app --host 127.0.0.1 --port 8002 --reload" },
    @{ Name = "menu-service (8003)"; Dir = "$Root\backend\menu-service"; Cmd = "$Root\backend\menu-service\.venv\Scripts\python.exe"; Args = "-m uvicorn app.main:app --host 127.0.0.1 --port 8003 --reload" },
    @{ Name = "order-service (8004)"; Dir = "$Root\backend\order-service"; Cmd = "$Root\backend\order-service\.venv\Scripts\python.exe"; Args = "-m uvicorn app.main:app --host 127.0.0.1 --port 8004 --reload" },
    @{ Name = "payment-service (8006)"; Dir = "$Root\backend\payment-service"; Cmd = "$Root\backend\payment-service\.venv\Scripts\python.exe"; Args = "-m uvicorn app.main:app --host 127.0.0.1 --port 8006 --reload" },
    @{ Name = "notification-service (8007)"; Dir = "$Root\backend\notification-service"; Cmd = "$Root\backend\notification-service\.venv\Scripts\python.exe"; Args = "-m uvicorn app.main:app --host 127.0.0.1 --port 8007 --reload" },
    @{ Name = "delivery-service (8008)"; Dir = "$Root\backend\delivery-service"; Cmd = "$Root\backend\delivery-service\.venv\Scripts\python.exe"; Args = "-m uvicorn app.main:app --host 127.0.0.1 --port 8008 --reload" },
    @{ Name = "api-gateway (8000)"; Dir = "$Root\backend\api-gateway"; Cmd = "$Root\backend\api-gateway\.venv\Scripts\python.exe"; Args = "-m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload" },
    @{ Name = "qissa-admin-backend (8005)"; Dir = "$Root\QISSA-admin\backend"; Cmd = "python"; Args = "manage.py runserver 127.0.0.1:8005" },
    @{ Name = "frontend (5173)"; Dir = "$Root\frontend"; Cmd = "npm.cmd"; Args = "run dev" },
    @{ Name = "qissa-admin-frontend (5174)"; Dir = "$Root\QISSA-admin\frontend"; Cmd = "npm.cmd"; Args = "run dev" }
)

Write-Host "Starting QISSA Restaurant stack..." -ForegroundColor Green
foreach ($svc in $Processes) {
    Start-Process -FilePath $svc.Cmd -ArgumentList $svc.Args -WorkingDirectory $svc.Dir
    Write-Host " -> Started $($svc.Name)"
}

Write-Host ""
Write-Host "Customer App : http://localhost:5173" -ForegroundColor Cyan
Write-Host "Agent Portal : http://localhost:5173/agent" -ForegroundColor Cyan
Write-Host "Owner Portal : http://localhost:5174/QISSA" -ForegroundColor Cyan
Write-Host "API Gateway  : http://127.0.0.1:8000/health" -ForegroundColor Cyan
