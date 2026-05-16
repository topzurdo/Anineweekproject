# Базовый образ для запуска ОДНОГО клиентского бота в изолированном контейнере.
#
# Используется Sandbox Orchestrator: каждый сгенерированный бот получает свой
# контейнер на основе этого образа, с кодом, смонтированным как volume.
#
# В проде запускается с runtime=runsc (gVisor) для изоляции от хостового ядра.

FROM python:3.12-slim

RUN useradd -r -u 1001 -m botuser

WORKDIR /bot

# Базовые зависимости, общие для всех ботов (aiogram 3 + интеграции)
COPY bot-runtime.requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt && rm -rf /root/.cache/pip

USER botuser

ENV PYTHONUNBUFFERED=1

# Код бота монтируется в /bot (main.py в корне)
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD /bin/sh -c "ps aux | grep [p]ython || exit 1"

CMD ["python", "main.py"]
