---
title: Añadir un modelo propio
summary: Cómo ejecutar un modelo que no está en el catálogo incorporado, con un archivo de catálogo explicado campo por campo y un ejemplo para cada familia de modelos.
order: 60
---

El motor incluye un catálogo incorporado de modelos. Para ejecutar un modelo que no está en él, se escribe un *archivo de catálogo*: un archivo JSON que enumera los modelos que el motor puede usar. Esta guía explica cada campo.

## Qué se puede añadir

Un modelo puede añadirse cuando alguno de los adaptadores del motor puede ejecutarlo. Un *adaptador* es la parte del motor que sabe cargar y llamar a un tipo de modelo.

| Adaptador | Ejecuta | Identifica idiomas | Marca los tiempos de las palabras |
|---|---|---|---|
| `whisper` | Cualquier modelo Whisper convertido al formato CTranslate2 que lee la biblioteca `faster-whisper`, incluidos los destilados | Sí | Sí |
| `onnx-asr` | Los modelos ONNX que ejecuta la biblioteca `onnx-asr`, como NVIDIA Parakeet y Canary | No | Sí, construidos a partir de las porciones de palabra cuyos tiempos marca el modelo |
| `cohere` | Los modelos Cohere Transcribe, con PyTorch | Sí | Sí |
| `prompted` | Modelos a los que se pregunta con palabras y se les indica el idioma por su nombre en inglés, como Rumble 2 Flash, con PyTorch | No | No, el motor los estima |

Un modelo de otro tipo necesita un adaptador nuevo en el código del motor, lo que queda fuera de esta guía.

Los pesos deben estar en un repositorio de Hugging Face, el almacén público de modelos, o ya colocados en la carpeta del modelo (véase [Sin acceso a Hugging Face](#sin-acceso-a-hugging-face)).

## El archivo de catálogo

`MODELS_FILE` nombra el archivo. Cuando está definida, el archivo **sustituye** al catálogo incorporado: el motor conoce entonces solo los modelos que el archivo enumera. Para seguir usando un modelo incorporado, como `whisper-tiny` para identificar los idiomas, copie su entrada en el archivo. Las entradas incorporadas están en la [Referencia de modelos](page:reference/models).

Un archivo completo con un modelo:

```json
{
  "default": "my-whisper",
  "identifier": "my-whisper",
  "models": [
    {
      "name": "my-whisper",
      "adapter": "whisper",
      "repository": "Systran/faster-distil-whisper-large-v3",
      "revision": "c3058b475261292e24a5412e3a7a1a3bfbcb4cc6",
      "languages": ["en"],
      "compute_type": "int8",
      "beam_size": 1,
      "memory_mb": 1800,
      "slot_memory_mb": 768
    }
  ],
  "routing": {}
}
```

### Campos del archivo

| Campo | Obligatorio | Significado |
|---|---|---|
| `models` | Sí | La lista de modelos |
| `default` | No | Nombre del modelo principal. Cuando se omite, el primer modelo de la lista. `ENGINE_MODEL` lo sustituye |
| `identifier` | No | Nombre del modelo que identifica los idiomas. `ENGINE_LANGUAGE_MODEL` lo sustituye. Cuando ninguno de los dos está definido, el motor lo deduce: véase [El modelo de idiomas](#el-modelo-de-idiomas) |
| `routing` | No | Idiomas que se envían a un modelo distinto del principal, como un objeto `{"language": "model name"}`. `ENGINE_LANGUAGE_ROUTES` lo sustituye |

Lo que se define en el entorno prevalece siempre sobre lo que dice el archivo.

### Campos de cada modelo

| Campo | Obligatorio | Significado |
|---|---|---|
| `name` | Sí | El nombre que se usa en `ENGINE_MODEL`, en las rutas y en las respuestas de la API. También es el nombre de la carpeta de sus pesos |
| `adapter` | Sí | `whisper`, `onnx-asr`, `cohere` o `prompted` |
| `repository` | Sí | Repositorio de los pesos en Hugging Face, como `owner/name` |
| `revision` | Sí | La revisión exacta que se descarga: el identificador completo del commit del repositorio, no un nombre de rama |
| `languages` | Sí | Los códigos de idioma que transcribe el modelo, en minúsculas |
| `memory_mb` | No | Memoria que ocupan los pesos una vez cargados, en mebibytes. Por defecto, 2048 |
| `slot_memory_mb` | No | Memoria que ocupa cada transcripción simultánea en su pico, con lotes de 8, en mebibytes. Por defecto, 768 |
| `analysis_memory_mb` | No | Memoria que ocupa un carril de análisis cuando este modelo identifica los idiomas, en mebibytes. Por defecto, `slot_memory_mb` |
| `transcript_modes` | No | Los estilos de transcripción que escribe el modelo, entre `verbatim` y `clean`; `verbatim` siempre entre ellos. Solo el adaptador `cohere` puede pedir `clean`, y solo Cohere Transcribe 2.0 lo tiene: el motor se detiene al arrancar si otro adaptador lo declara. Por defecto, `["verbatim"]` |
| `clip_seconds` | No | El tramo de habla más largo que el modelo escucha en un clip, en segundos, como mínimo 1: el máximo que una solicitud puede dar a `region_max_seconds`. Para Cohere Transcribe es `max_audio_clip_s` en el `processor_config.json` del modelo (35 para la 2.0); Whisper escucha 30. Por defecto, 30 |

Una solicitud que pide un estilo o una longitud que un modelo de sus idiomas no admite se rechaza con `option_unsupported`; el motor nunca la transcribe con otras opciones.

Fije la revisión a un commit para que todos los despliegues ejecuten exactamente los mismos pesos, y para que un cambio en el repositorio no pueda alterar sus resultados sin que usted lo sepa.

Enumere en `languages` solo los idiomas para los que quiere que se use el modelo. El motor confía en esta lista: envía al modelo toda región cuyo idioma figure en ella.

### Campos del adaptador `whisper`

| Campo | Valor predeterminado | Significado |
|---|---|---|
| `compute_type` | `int8` | Precisión de los pesos en memoria: `int8`, `int8_float32` o `float32`. Cuanto menor, más rápido y más ligero |
| `beam_size` | `1` | Cuántos textos candidatos conserva el modelo mientras escribe. 1 conserva uno. En el estudio, las ejecuciones de Whisper con un *beam* de 5 omitieron frases enteras y cometieron más errores que las ejecuciones con un beam de 1 |

### Campos del adaptador `onnx-asr`

| Campo | Obligatorio | Significado |
|---|---|---|
| `model` | Sí | El nombre del modelo para la biblioteca `onnx-asr`, por ejemplo `nemo-parakeet-tdt-0.6b-v3` o `nemo-canary-1b-v2` |
| `quantization` | No | `int8` para usar los archivos de 8 bits del repositorio. Si se omite, los archivos de precisión completa |
| `takes_language` | No | `true` cuando hay que indicar al modelo el idioma del audio, como ocurre con Canary. Por defecto, `false` |

### Campos del adaptador `prompted`

| Campo | Obligatorio | Significado |
|---|---|---|
| `names` | No | Un objeto que asocia cada código de idioma con el nombre en inglés que se indica al modelo, para los códigos de los que el motor no tiene nombre: `{"gl": "Galician"}` |

El motor tiene nombres incorporados para los 45 idiomas de Rumble 2 Flash. Un código sin nombre se indica al modelo como el propio código.

## Las cifras de memoria

El motor planifica cuántas transcripciones ejecuta a la vez a partir de `memory_mb` y `slot_memory_mb` (véase [Ventanas y capacidad](page:concepts/windows-and-capacity#el-plan-de-capacidad-del-motor)). Unas cifras demasiado bajas permiten al motor planificar más ranuras de las que caben, y el contenedor puede entonces quedarse sin memoria. Unas cifras demasiado altas desaprovechan la máquina.

Las entradas del catálogo incorporado sirven de referencia: parta de las cifras de un modelo de la misma familia y de tamaño similar. Para comprobarlas, fije el número de ranuras con `ENGINE_SLOTS`, primero en 1 y después en un número mayor, y observe la memoria del contenedor mientras transcribe varios medios a la vez.

## El modelo de idiomas

Un medio puede contener varios idiomas, por lo que un modelo debe identificar el idioma de cada región. Cuando ni `identifier` ni `ENGINE_LANGUAGE_MODEL` lo nombran, el motor decide:

| Catálogo y modelo principal | Modelo de idiomas |
|---|---|
| El modelo principal usa el adaptador `cohere` | El modelo principal |
| El catálogo tiene un modelo llamado `whisper-tiny` y el modelo principal usa otro adaptador | `whisper-tiny` |
| El modelo principal usa el adaptador `whisper` y el catálogo no tiene `whisper-tiny` | El modelo principal |
| El modelo principal usa `onnx-asr` o `prompted` y el catálogo no tiene `whisper-tiny` | No puede deducirse ninguno: el motor se detiene en el arranque y pide uno |

Un modelo con el adaptador `onnx-asr` o `prompted` no puede ser el modelo de idiomas.

El motor detecta solo los idiomas que el modelo de idiomas enumera en su propio `languages`. Incluya en esa entrada todos los idiomas que quiera que se detecten.

## Ejemplos

### Un Whisper destilado para inglés

El archivo mostrado más arriba. Se ejecuta con:

```bash
MODELS_FILE=/config/models.json
```

Como el archivo nombra `default` e `identifier`, no hace falta ninguna otra variable.

### Un modelo ONNX con Whisper tiny para identificar los idiomas

```json
{
  "default": "my-parakeet",
  "models": [
    {
      "name": "my-parakeet",
      "adapter": "onnx-asr",
      "model": "nemo-parakeet-tdt-0.6b-v3",
      "quantization": "int8",
      "repository": "istupakov/parakeet-tdt-0.6b-v3-onnx",
      "revision": "8f23f0c03c8761650bdb5b40aaf3e40d2c15f1ce",
      "languages": ["de", "en", "es", "fr", "it", "pt"],
      "memory_mb": 2048,
      "slot_memory_mb": 640
    },
    {
      "name": "whisper-tiny",
      "adapter": "whisper",
      "repository": "Systran/faster-whisper-tiny",
      "revision": "d90ca5fe260221311c53c58e660288d3deb8d356",
      "languages": ["de", "en", "es", "fr", "it", "pt"],
      "compute_type": "int8",
      "beam_size": 1,
      "memory_mb": 192,
      "slot_memory_mb": 256
    }
  ]
}
```

El primer modelo no identifica idiomas, por lo que el motor usa `whisper-tiny`, que encuentra en el archivo.

### Un modelo incorporado más uno propio, con una ruta

```json
{
  "default": "cohere-transcribe-2.0-nano",
  "identifier": "whisper-tiny",
  "models": [
    {
      "name": "cohere-transcribe-2.0-nano",
      "adapter": "cohere",
      "repository": "CohereLabs/cohere-transcribe-2.0-nano",
      "revision": "5c711e69110b7a9759876fe2e1ad4d831ab7bdc8",
      "languages": ["ar", "de", "el", "en", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt", "vi", "zh"],
      "memory_mb": 2048,
      "slot_memory_mb": 768
    },
    {
      "name": "whisper-tiny",
      "adapter": "whisper",
      "repository": "Systran/faster-whisper-tiny",
      "revision": "d90ca5fe260221311c53c58e660288d3deb8d356",
      "languages": ["ar", "de", "el", "en", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt", "ru", "vi", "zh"],
      "memory_mb": 192,
      "slot_memory_mb": 256
    },
    {
      "name": "rumble-2-flash",
      "adapter": "prompted",
      "repository": "Reson8/Rumble-2-Flash",
      "revision": "95bd5f9133a2398e5e48a98c089fe48e122bde97",
      "languages": ["ru"],
      "memory_mb": 2560,
      "slot_memory_mb": 1024
    }
  ],
  "routing": { "ru": "rumble-2-flash" }
}
```

Aquí Cohere Transcribe es el modelo principal, el ruso va a Rumble 2 Flash y Whisper tiny distingue los quince idiomas.

## Entregar el archivo al motor

El archivo debe poder leerse dentro del contenedor del motor.

En la instalación con Compose, una forma es ponerlo en la carpeta `secrets`, que el contenedor del motor ya monta en modo de solo lectura, y nombrarlo en `engine.env`:

```bash
MODELS_FILE=/run/secrets/transcription-service/models.json
```

En Kubernetes, póngalo en un config map, móntelo en el despliegue del motor y defina `MODELS_FILE` con su ruta en el config map `transcription-service-engine-config`.

Reinicie el motor. Descarga los pesos del modelo principal y del modelo de idiomas en `MODEL_DIR/<name>` y se declara listo cuando ambos están cargados.

## Comprobar

| Comprobación | Cómo |
|---|---|
| El motor arrancó | Su registro muestra el plan y una línea `model <name> loaded` por modelo |
| El archivo se entendió | Un adaptador desconocido, un nombre de modelo desconocido o un modelo de idiomas que no puede identificar idiomas detienen el motor en el arranque con un mensaje que dice qué está mal |
| Los idiomas son los esperados | `GET /v1/languages` |
| Los modelos y el plan | `GET /v1/operations/engine` |
| El texto es bueno | Transcribir medios que usted conoce, en cada idioma |

## Sin acceso a Hugging Face

El motor guarda los pesos de cada modelo en `MODEL_DIR/<name>`, con un archivo llamado `.revision` que contiene la revisión. Cuando ese archivo contiene la revisión del catálogo, la carpeta se usa tal como está y no se toca la red.

Para ejecutar en una red cerrada, arranque el motor una vez donde tenga acceso, con el mismo catálogo, y copie el contenido de `MODEL_DIR` al volumen del despliegue cerrado.

## Licencias

Cada modelo se publica con su propia licencia. Lea la licencia de un modelo en su repositorio antes de usarlo.
