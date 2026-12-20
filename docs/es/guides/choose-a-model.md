---
title: Elegir un modelo
summary: Cómo decidir qué modelo de voz ejecuta el motor, con las cifras medidas de cada uno, y cómo definir el modelo principal, el modelo de idiomas y las rutas de idioma.
order: 50
---

El motor transcribe con el modelo que usted nombra. Esta guía ayuda a elegir uno a partir de las cifras del estudio, muestra las tres variables que intervienen y da una configuración preparada para cuatro casos habituales.

Si los términos *modelo principal*, *modelo de idiomas* y *ruta* le resultan nuevos, lea antes [Modelos](page:concepts/models).

Las cifras del estudio se midieron fuera del servicio. [Comprobación dentro del motor](page:studies/engine-validation) da el error, la velocidad y la memoria de cada modelo del catálogo dentro del motor.

## Las tres variables

Las tres son variables del motor. En la instalación con Compose van en `engine.env`; en Kubernetes, en el config map `transcription-service-engine-config`. El motor las lee cuando arranca, por lo que un cambio exige reiniciar el motor.

| Variable | Valor predeterminado | Significado |
|---|---|---|
| `ENGINE_MODEL` | `cohere-transcribe-2.0-nano` | El modelo principal: transcribe todos los idiomas que no se envían a otro modelo |
| `ENGINE_LANGUAGE_MODEL` | El modelo principal cuando es Cohere Transcribe; `whisper-tiny` junto a cualquier otro modelo principal | El modelo que identifica el idioma de cada región |
| `ENGINE_LANGUAGE_ROUTES` | Vacío | Idiomas que se envían a otro modelo, como pares `language=model` separados por comas |

Un nombre que no está en el catálogo detiene el motor en el arranque con un mensaje que enumera los nombres válidos.

## Las cifras para decidir

La tabla da, para cada modelo del catálogo incorporado, lo que midió el estudio. Cómo leerla:

- **Tasa de error de palabras** es la proporción de palabras mal escritas, como media de cinco idiomas (español, portugués, francés, italiano e inglés). Se midió sobre grabaciones de cinco minutos de habla leída con transcripciones humanas. Cuanto más baja, mejor.
- **Velocidad** son las horas de audio transcritas por hora de reloj, con una transcripción en 8 hilos en un contenedor de 20 núcleos, sin tarjeta gráfica. Cuanto más alta, mejor.
- **Memoria máxima** es la mayor cantidad de memoria que usó el proceso en esa ejecución.
- **Pesos** y **por transcripción** son las cifras con las que el motor planifica sus ranuras, tomadas de su catálogo. No son mediciones del estudio.

El equipo era una estación de trabajo con un procesador Intel Core i9-14900KF. Las velocidades absolutas en otros procesadores son distintas; lo que se mantiene es el orden entre los modelos.

| `ENGINE_MODEL` | Idiomas | Tasa de error de palabras | Velocidad | Memoria máxima | Pesos | Por transcripción |
|---|---|---|---|---|---|---|
| `cohere-transcribe-2.0-nano` | 14 | 3.38 % | 31.8× | 4.2 GB | 2048 MB | 1280 MB |
| `rumble-2-flash` | 45 | 4.07 % | 11.3× | 4.1 GB | 2560 MB | 1024 MB |
| `whisper-large-v3-turbo` | 99 | 4.41 % | 10.0× | 3.9 GB | 1792 MB | 768 MB |
| `whisper-large-v3` | 99 | 4.52 % | 5.6× | 7.7 GB | 4352 MB | 1280 MB |
| `parakeet-tdt-0.6b-v3` | 25 europeos | 4.67 % | 19.7× | 3.4 GB | 2816 MB | 640 MB |
| `whisper-medium` | 99 | 4.97 % | 10.4× | 4.5 GB | 1792 MB | 768 MB |
| `canary-1b-v2-int8` | 25 europeos | 5.10 % | 8.0× | 3.6 GB | 2304 MB | 768 MB |
| `parakeet-tdt-0.6b-v3-int8` | 25 europeos | 5.69 % | 27.7× | 2.6 GB | 2048 MB | 640 MB |
| `whisper-small` | 99 | 9.08 % | 13.9× | 1.4 GB | 896 MB | 512 MB |
| `whisper-base` | 99 | Sin medir | Sin medir | Sin medir | 384 MB | 384 MB |
| `whisper-tiny` | 99 | Sin medir | Sin medir | Sin medir | 192 MB | 256 MB |

Notas sobre las filas:

- La fila de Cohere es la ejecución con lotes de 4 regiones ordenadas por duración. Con lotes de 8, el tamaño que el motor planifica por defecto, el estudio midió el mismo 3.38 % a 33.3× y 4.6 GB.
- Las filas de Whisper large-v3 turbo, large-v3 y medium son las ejecuciones con lotes de 8 y *beam* 1, que es como el motor ejecuta Whisper.
- La fila de Whisper small se midió región a región con beam 5. El estudio no la midió tal como la ejecuta el motor.
- Whisper base y tiny no se midieron como modelos de transcripción. Whisper tiny se midió como detector de idioma: véase [Identificación del idioma](page:studies/language-identification).

Los resultados completos, por idioma y con todas las demás métricas, están en [Modelos de voz](page:studies/speech-models). El repositorio y la revisión exactos de cada modelo están en la [Referencia de modelos](page:reference/models).

## Cómo decidir

Recorra estas preguntas en orden.

1. **¿Qué idiomas hay que transcribir?** Un modelo que no conoce un idioma no puede transcribirlo. Las listas completas están en la [Referencia de modelos](page:reference/models). Si todos los idiomas están entre los 14 de Cohere Transcribe, el modelo predeterminado es el más exacto y el más rápido del catálogo.
2. **¿Cuánta memoria tiene el motor?** Los pesos de todos los modelos elegidos, más la memoria por transcripción multiplicada por el número de ranuras, deben caber en el presupuesto (el 80 % de la memoria del contenedor por defecto). Un modelo que deja sitio para una sola ranura desaprovecha los núcleos.
3. **¿Se necesitan tiempos de palabra exactos?** Todos los modelos marcan los tiempos de sus palabras salvo `rumble-2-flash`, para el que el motor los estima.
4. **¿El audio tiene ruido?** Con ruido añadido a 10 dB sobre habla leída en español, el estudio midió un 3.0 % de palabras erróneas con Cohere Transcribe nano, un 1.9 % con Whisper large-v3 turbo y un 9.4 % con Parakeet con pesos de 32 bits.
5. **Entre los modelos que quedan, ¿exactitud o velocidad?** Lea las dos columnas de la tabla.

## Cuatro casos habituales

### La mejor calidad en los 14 idiomas

Árabe, chino, neerlandés, inglés, francés, alemán, griego, italiano, japonés, coreano, polaco, portugués, español y vietnamita. Es el valor predeterminado; no hace falta definir nada.

```bash
ENGINE_MODEL=cohere-transcribe-2.0-nano
```

Cohere Transcribe identifica los idiomas por sí mismo, por lo que no se carga un segundo modelo.

### Muchos idiomas

Para los idiomas que no están entre esos 14, los dos modelos más amplios son Whisper large-v3 turbo, con 99 idiomas, y Rumble 2 Flash, con 45.

```bash
ENGINE_MODEL=whisper-large-v3-turbo
```

o

```bash
ENGINE_MODEL=rumble-2-flash
```

En el estudio, Rumble 2 Flash cometió algo menos de errores (4.07 % frente a 4.41 %) a una velocidad similar (11.3× frente a 10.0×), pero no marca los tiempos de sus palabras. Es preferible Whisper large-v3 turbo cuando los subtítulos deben ser exactos en el tiempo, o cuando un idioma solo está en su lista.

En ambos casos el motor carga además Whisper tiny para identificar los idiomas, unos 0.5 GiB más.

### Poca memoria

```bash
ENGINE_MODEL=parakeet-tdt-0.6b-v3-int8
```

El Parakeet int8 usó 2.6 GB como máximo en el estudio y fue el segundo modelo más rápido del catálogo, con 27.7×, con un 5.69 % de palabras erróneas. Conoce 25 idiomas europeos.

Cuando los idiomas necesarios no están entre esos 25, `whisper-small` conoce 99 y usó 1.4 GB, a cambio de un 9.08 % de palabras erróneas:

```bash
ENGINE_MODEL=whisper-small
```

Con poca memoria, compruebe el plan después de arrancar: puede que en el motor quepa una sola ranura. Véase [Comprobar lo que se ejecuta](#comprobar-lo-que-se-ejecuta).

### Un idioma que el modelo principal no conoce

Mantenga un modelo principal rápido y envíe solo los idiomas que faltan a otro más amplio. Este ejemplo, que parte de un modelo principal con 25 idiomas europeos, añade el japonés y el chino:

```bash
ENGINE_MODEL=parakeet-tdt-0.6b-v3-int8
ENGINE_LANGUAGE_ROUTES=ja=whisper-large-v3-turbo,zh=whisper-large-v3-turbo
```

Lo mismo con el modelo predeterminado, añadiendo el ruso y el ucraniano:

```bash
ENGINE_MODEL=cohere-transcribe-2.0-nano
ENGINE_LANGUAGE_MODEL=whisper-tiny
ENGINE_LANGUAGE_ROUTES=ru=whisper-large-v3-turbo,uk=whisper-large-v3-turbo
```

> [!IMPORTANT]
> El motor detecta solo los idiomas que conoce su modelo de idiomas. Cohere Transcribe conoce sus 14, así que con él como modelo de idiomas un idioma con ruta, como el ruso, nunca se detecta: se transcribe solo cuando la solicitud lo indica como su único idioma. Definir `ENGINE_LANGUAGE_MODEL=whisper-tiny` permite al motor detectar también los idiomas con ruta. Si `LANGUAGE_CANDIDATES` está definida, añada también a ella los idiomas con ruta.

Cada modelo nombrado ocupa memoria. En el segundo ejemplo el motor mantiene tres: 2048 MB, 192 MB y 1792 MB de pesos. Un modelo con ruta se carga la primera vez que llega una región en su idioma.

## Comprobar lo que se ejecuta

Después de reiniciar el motor, pregunte al servicio qué idiomas transcribe y con qué modelo:

```bash
curl -H "authorization: Bearer svk_admin.…" https://transcription.example.org/v1/languages
```

```json
{
  "items": [
    { "language": "en", "model": "cohere-transcribe-2.0-nano" },
    { "language": "es", "model": "cohere-transcribe-2.0-nano" },
    { "language": "ru", "model": "whisper-large-v3-turbo" }
  ]
}
```

Y qué planificó el motor con esos modelos:

```bash
curl -H "authorization: Bearer svk_admin.…" https://transcription.example.org/v1/operations/engine
```

```json
{
  "device": "cpu",
  "cores": 16,
  "slots": 4,
  "slots_free": 4,
  "threads_per_slot": 4,
  "batch_size": 8,
  "memory_budget_bytes": 25769803776,
  "media_prepared": 0,
  "model": "cohere-transcribe-2.0-nano",
  "language_model": "whisper-tiny",
  "language_routes": { "ru": "whisper-large-v3-turbo", "uk": "whisper-large-v3-turbo" },
  "models": [
    { "name": "cohere-transcribe-2.0-nano", "languages": ["ar", "de", "el", "en", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt", "vi", "zh"] },
    { "name": "whisper-tiny", "languages": [] },
    { "name": "whisper-large-v3-turbo", "languages": ["ru", "uk"] }
  ]
}
```

| Comprobación | Dónde |
|---|---|
| El modelo principal es el que usted definió | `model` |
| El modelo de idiomas es el que usted espera | `language_model` |
| Cada idioma con ruta va a su modelo | `language_routes` y `models` |
| El motor tiene más de una ranura | `slots` |

Un modelo que solo identifica idiomas aparece sin idiomas propios.

La primera llamada necesita `transcriptions:read`; la segunda necesita `operations:read`.

## Un modelo que no está en la tabla

Cualquier modelo Whisper en el formato CTranslate2, cualquier modelo ONNX que ejecute la biblioteca `onnx-asr` y otros modelos de las familias admitidas pueden añadirse con un archivo de catálogo. Véase [Añadir un modelo propio](page:guides/add-your-own-model).
