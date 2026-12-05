FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8005

HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8005/health/', timeout=2)"

CMD ["sh", "-c", "python manage.py migrate && python seed_admin.py && python manage.py runserver 0.0.0.0:8005"]
