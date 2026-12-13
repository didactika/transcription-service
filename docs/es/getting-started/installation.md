---
title: Instalación
summary: Requisitos y pasos para ejecutar el servicio con Docker Compose o Kubernetes, comprobar que funciona y actualizarlo.
order: 20
---

Esta página lleva del repositorio a un servicio en marcha. La primera parte usa Docker Compose en una sola máquina. La segunda trata Kubernetes.

## Requisitos

| Qué | Por qué |
|---|---|
| Docker con Docker Compose, o un clúster de Kubernetes con `kubectl` | El servicio se entrega como imágenes de contenedor |
| Memoria para el motor | El archivo de Compose limita el motor a 16 GB y la base de Kubernetes a 16 GiB. El modelo predeterminado necesita unos 2 GiB para sus pesos más unos 0.75 GiB por cada tarea que ejecuta a la vez. Un modelo más pequeño cabe en menos: véase [Elegir un modelo](page:guides/choose-a-model) |
| Núcleos para el motor | El motor usa hasta cuatro hilos por cada tarea que ejecuta a la vez, de modo que más núcleos permiten más trabajo en paralelo. La base de Kubernetes pide 4 núcleos |
| Disco para el motor | Un volumen para los pesos de los modelos (la base de Kubernetes reclama 20 Gi) y un espacio temporal para el audio que se está transcribiendo, unos 115 MB por hora de audio (20 GB por defecto) |
| PostgreSQL | El archivo de Compose arranca PostgreSQL 17. En Kubernetes, la base de datos la aporta usted |
| RabbitMQ | Solo cuando se usan órdenes y eventos. El archivo de Compose arranca RabbitMQ 4 con el perfil `events` |
| Red de salida desde el motor | Para leer los medios y para descargar los pesos de Hugging Face la primera vez que arranca |
| `openssl` | Para crear el token compartido entre el plano de control y el motor |

No hace falta tarjeta gráfica: el motor funciona con el procesador.

## Docker Compose

Todos los comandos se ejecutan desde `etc/compose`, en el repositorio.

### 1. Crear los archivos de configuración

```bash
cd etc/compose
cp transcription-service.env.example transcription-service.env
cp engine.env.example engine.env
```

| Archivo | Para qué sirve |
|---|---|
| `transcription-service.env` | Las variables de los cuatro procesos del plano de control: base de datos, dirección del motor, hosts permitidos, eventos |
| `engine.env` | Las variables del motor: hosts permitidos, modelo, proporción de memoria |

Abra ambos archivos y asigne a `MEDIA_ALLOWED_HOSTS` los hosts de los que proceden sus medios, separados por comas. El valor debe ser el mismo en los dos archivos, porque el plano de control comprueba la dirección cuando llega la solicitud y el motor la comprueba de nuevo cuando lee el audio. Un valor vacío permite cualquier host público.

Cada variable se explica en [Variables de entorno](page:reference/environment-variables).

### 2. Crear los secretos

```bash
mkdir -p secrets
openssl rand -hex 32 > secrets/engine-token
```

La carpeta `secrets` se monta en los contenedores en modo de solo lectura. `secrets/engine-token` es el token que el plano de control envía al motor en cada llamada; debe tener al menos 32 caracteres.

### 3. Crear la primera clave de servicio

Una *clave de servicio* es la credencial que un cliente envía a la API. Este comando crea una que permite hacerlo todo:

```bash
docker compose run --rm --no-deps --entrypoint node api dist/main.keys.js \
  --id admin --scopes transcriptions:read,transcriptions:write,operations:read
```

Imprime dos cosas: la clave, que se muestra solo esta vez, y una entrada para el archivo de claves, que contiene únicamente una huella de la clave.

```text
Key (shown once, give it to whoever will use it):
svk_admin.…

Entry for AUTH_KEYS_FILE:
{
  "id": "admin",
  "hash": "$argon2id$…",
  "scopes": ["transcriptions:read", "transcriptions:write", "operations:read"]
}
```

Guarde la clave en un lugar seguro. Escriba la entrada en `secrets/keys.json`, dentro de una lista `keys`:

```json
{
  "keys": [
    {
      "id": "admin",
      "hash": "$argon2id$…",
      "scopes": ["transcriptions:read", "transcriptions:write", "operations:read"]
    }
  ]
}
```

[Autenticación](page:guides/authentication) explica los ámbitos, las fechas de caducidad y cómo rotar las claves.

### 4. Arrancar el servicio

```bash
POSTGRES_PASSWORD=change-me docker compose up -d
```

`POSTGRES_PASSWORD` es la contraseña del contenedor de PostgreSQL y es obligatoria. Debe coincidir con la contraseña que figura en `DATABASE_URL`, en `transcription-service.env`.

El comando arranca, en este orden:

| Contenedor | Qué hace |
|---|---|
| `postgres` | La base de datos, con sus datos en el volumen `postgres-data` |
| `migrate` | Aplica las migraciones de la base de datos y termina |
| `api` | La API HTTP en el puerto 3000 del host |
| `worker` | El trabajo en segundo plano |
| `engine` | El motor de voz, con los pesos en el volumen `models` |

La primera vez que arranca, el motor descarga los pesos de su modelo, en la revisión exacta de su catálogo, en el volumen `models`. El motor solo se declara listo cuando el modelo está cargado.

Para usar órdenes y eventos, asigne `EVENTS_ENABLED=true` en `transcription-service.env` y añada el perfil `events`, que arranca además RabbitMQ, el `subscriber` y el `publisher`:

```bash
POSTGRES_PASSWORD=change-me docker compose --profile events up -d
```

### 5. Comprobar que funciona

```bash
curl http://localhost:3000/health/ready
```

```json
{ "status": "ok", "checks": { "database": "ok" } }
```

Después, pregunte al motor qué ha cargado, con la clave creada en el paso 3:

```bash
curl -H "authorization: Bearer svk_admin.…" http://localhost:3000/v1/operations/engine
```

La respuesta enumera las ranuras, los hilos y los modelos. Un `503` con el código `engine_unavailable` significa que el motor todavía está cargando su modelo; `docker compose logs engine` muestra el avance.

Continúe con [Primera solicitud](page:getting-started/first-request).

### Ajustes del archivo de Compose

Estas variables las lee el propio Docker Compose, del shell o de un archivo `.env` situado junto a `docker-compose.yaml`.

| Variable | Valor predeterminado | Qué es |
|---|---|---|
| `POSTGRES_PASSWORD` | ninguno, obligatoria | Contraseña del contenedor de PostgreSQL |
| `RABBITMQ_PASSWORD` | `change-me` | Contraseña del contenedor de RabbitMQ |
| `TRANSCRIPTION_PORT` | `3000` | Puerto del host en el que escucha la API |
| `TRANSCRIPTION_ENGINE_MEMORY` | `16g` | Límite de memoria del contenedor del motor. El motor planifica su trabajo a partir de este límite |
| `TRANSCRIPTION_ENGINE_CACHE_SIZE` | `20g` | Tamaño del espacio temporal del motor, donde se guarda el audio que se está transcribiendo |
| `TRANSCRIPTION_IMAGE`, `TRANSCRIPTION_MIGRATE_IMAGE`, `TRANSCRIPTION_ENGINE_IMAGE` | versión `1.0.0` | Las tres imágenes |
| `TRANSCRIPTION_ENV_FILE`, `TRANSCRIPTION_ENGINE_ENV_FILE` | `./transcription-service.env`, `./engine.env` | Los dos archivos de configuración |

## Kubernetes

`etc/kubernetes/base` contiene los manifiestos, escritos para Kustomize. `etc/kubernetes/overlays/example` es un overlay para copiar y adaptar.

| Manifiesto de la base | Qué crea |
|---|---|
| `api-deployment.yaml`, `api-service.yaml` | Dos copias de la API y su servicio en el puerto 80 |
| `worker-deployment.yaml` | Un worker |
| `subscriber-deployment.yaml`, `publisher-deployment.yaml` | Un `subscriber` y un `publisher` |
| `engine-deployment.yaml`, `engine-service.yaml` | Un motor, accesible solo dentro del clúster en el puerto 8090 |
| `models-claim.yaml` | Una reclamación de volumen de 20 Gi para los pesos |
| `migrate-job.yaml` | El trabajo que aplica las migraciones de la base de datos |
| `network-policy.yaml` | Quién puede llegar a qué: véase [Seguridad](page:concepts/security#red) |
| `pod-disruption-budget.yaml` | Al menos un pod de la API sigue activo durante el mantenimiento |
| `service-account.yaml` | Una cuenta de servicio sin token de API montado |

### 1. Preparar el overlay

La base espera tres secretos. El overlay de ejemplo los construye a partir de archivos que usted crea junto a él:

| Secreto | Archivo del overlay | Contenido |
|---|---|---|
| `transcription-service-env` | `transcription-service.env` (copie `transcription-service.env.example`) | `DATABASE_URL` y `RABBITMQ_URL` |
| `transcription-service-keys` | `secrets/keys.json` | Las claves de servicio, como en el paso 3 anterior |
| `transcription-service-engine` | `secrets/engine-token` | El token compartido con el motor |

Cree una clave con la imagen del servicio:

```bash
docker run --rm --entrypoint node ghcr.io/didactika/transcription-service:1.0.0 dist/main.keys.js \
  --id admin --scopes transcriptions:read,transcriptions:write,operations:read
```

En el `kustomization.yaml` del overlay, defina `PUBLIC_BASE_URL`, `MEDIA_ALLOWED_HOSTS` (en los dos config maps) y todo lo demás que difiera de los valores predeterminados.

### 2. Aplicar

```bash
kubectl apply -k etc/kubernetes/overlays/example
```

Ejecute el trabajo de migración antes de que arranquen los demás pods de una versión nueva. Asigne al motor los núcleos y la memoria que debe usar mediante los `resources` de su despliegue: el motor mide los límites de su contenedor y planifica sus ranuras a partir de ellos.

### 3. Comprobar

```bash
kubectl -n transcription-service get pods
kubectl -n transcription-service logs deploy/transcription-service-engine
```

El pod del motor pasa a estar listo cuando su modelo está cargado. Su sonda de arranque espera hasta 15 minutos a la primera descarga.

[Despliegue y dimensionamiento](page:guides/deployment-and-sizing) explica cuántos procesos de cada tipo ejecutar y cómo dimensionar el motor.

## Actualización

1. Lea el registro de cambios de la versión nueva.
2. Cambie las etiquetas de las imágenes: las tres variables `TRANSCRIPTION_*_IMAGE` en Compose, o la sección `images` de la base o del overlay de Kustomize.
3. Aplique primero las migraciones de la base de datos. En Compose, el contenedor `migrate` se ejecuta antes que los demás en cada `docker compose up -d`. En Kubernetes, ejecute el trabajo de migración antes de actualizar los despliegues; el clúster elimina un trabajo terminado una hora después de que acabe, por lo que puede aplicarse de nuevo.
4. Arranque la versión nueva. El trabajo en curso no se pierde: los trabajos permanecen en la cola de PostgreSQL y se toman de nuevo. Véase [Cómo funciona](page:concepts/how-it-works#fallos-y-reinicios).

Una versión nueva del motor que fije otra revisión de un modelo descarga esa revisión la primera vez que arranca.
