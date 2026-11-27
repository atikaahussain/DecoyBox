FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends strace \
    && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir setuptools wheel
RUN useradd -m victim
COPY decoybox/tripwire.py /opt/tripwire.py
COPY docker/runner.py /opt/runner.py
USER victim
