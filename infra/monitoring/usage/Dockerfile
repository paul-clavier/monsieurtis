# Sends the costs and usage of the providers to Grafana (see ../usage.tf).
FROM python:3.13-slim
RUN pip install --no-cache-dir modal==1.7.1 && useradd --create-home usage
COPY collect.py /collect.py
USER usage
ENTRYPOINT ["python", "/collect.py"]
