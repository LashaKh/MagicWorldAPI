# AI Media Generation API Documentation

## Overview

The AI Media Generation API is a serverless REST API for generating images, music, and videos using AI models. It's deployed on Netlify Functions and designed for integration with Unity game AI bots.

**Base URL (Production):** `https://your-site.netlify.app/api`
**Base URL (Development):** `http://localhost:8888/api`

**Version:** 1.0.0
**License:** MIT

---

## Features

- **Synchronous Image Generation**: Generate images instantly using Google Gemini API
- **Asynchronous Music Generation**: Create music tracks with AI Music API (Suno, Producer, Nuro models)
- **Asynchronous Video Generation**: Generate videos using fal.ai with optional webhook support
- **Health Monitoring**: Check API and external service status
- **CORS Enabled**: Suitable for browser-based clients
- **Job Polling**: Track progress of long-running generation tasks

---

## Authentication

Currently, the API is **public** and does not require authentication. An optional API key system (`X-API-Key` header) is reserved for future rate limiting and usage tracking.

**Future Authentication Header:**
```
X-API-Key: your-api-key-here
```

---

## Rate Limiting

**Current Status**: No rate limiting enforced.

**Planned**: 10 requests per minute per IP address.

When rate limiting is active, exceeded limits will return:
- **Status Code**: `429 Too Many Requests`
- **Error Code**: `RATE_LIMIT_EXCEEDED`
- **Header**: `Retry-After: {seconds}`

---

## Common Response Format

### Success Response
```json
{
  "success": true,
  // ... additional fields specific to endpoint
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "timestamp": "2025-11-08T10:00:00Z",
    "retryable": true,
    "retryAfter": 60,
    "details": {
      // Optional additional context
    }
  }
}
```

---

## Error Codes

| Code | Description | HTTP Status | Retryable |
|------|-------------|-------------|-----------|
| `INVALID_PROMPT` | Prompt is missing or invalid | 400 | No |
| `INVALID_PARAMETERS` | Request parameters are invalid | 400 | No |
| `PROMPT_TOO_LONG` | Prompt exceeds maximum length | 400 | No |
| `UNAUTHORIZED` | Authentication failed | 401 | No |
| `CONTENT_POLICY_VIOLATION` | Content violates usage policies | 403 | No |
| `RATE_LIMIT_EXCEEDED` | Too many requests | 429 | Yes |
| `JOB_NOT_FOUND` | Job ID does not exist | 404 | No |
| `API_ERROR` | External API error | 500 | Yes |
| `SERVICE_UNAVAILABLE` | External service is down | 503 | Yes |
| `TIMEOUT` | Request timed out | 504 | Yes |
| `INTERNAL_ERROR` | Unexpected server error | 500 | Yes |
| `STORAGE_ERROR` | Job storage system error | 500 | Yes |

---

## Endpoints

### 1. Health Check

Check the health status of the API and external services.

**Endpoint:** `GET /health`

**Response:** `200 OK`

```json
{
  "status": "healthy",
  "services": {
    "gemini": {
      "status": "ok",
      "latency": 120,
      "lastChecked": "2025-11-08T10:00:00Z"
    },
    "aiMusic": {
      "status": "ok",
      "latency": 250,
      "lastChecked": "2025-11-08T10:00:00Z"
    },
    "falAi": {
      "status": "ok",
      "latency": 180,
      "lastChecked": "2025-11-08T10:00:00Z"
    }
  },
  "timestamp": "2025-11-08T10:00:00Z"
}
```

**Health Status Values:**
- `healthy`: All services operational
- `degraded`: Some services experiencing issues
- `unhealthy`: Critical services down

**Service Status Values:**
- `ok`: Service responding normally
- `error`: Service unavailable or returning errors
- `unknown`: Service status could not be determined

**Example Request:**
```bash
curl -X GET https://your-site.netlify.app/api/health
```

---

### 2. Generate Image

Synchronously generate an image from a text prompt using Google Gemini API.

**Endpoint:** `POST /generate-image`

**Request Body:**
```json
{
  "prompt": "a magical forest with glowing mushrooms"
}
```

**Request Schema:**
| Field | Type | Required | Constraints | Description |
|-------|------|----------|-------------|-------------|
| `prompt` | string | Yes | 1-1000 chars | Text description of the image |

**Response:** `200 OK`

```json
{
  "success": true,
  "image": "data:image/png;base64,iVBORw0KGgoAAAANS...",
  "mimeType": "image/png",
  "generatedAt": "2025-11-08T10:00:05Z"
}
```

**Response Fields:**
| Field | Type | Description |
|-------|------|-------------|
| `success` | boolean | Always `true` for successful responses |
| `image` | string | Base64-encoded image with data URL prefix |
| `mimeType` | string | Image format: `image/png`, `image/jpeg`, or `image/webp` |
| `generatedAt` | string | ISO 8601 timestamp of generation |

**Error Responses:**
- `400 Bad Request`: Invalid prompt
- `500 Internal Server Error`: Generation failed
- `503 Service Unavailable`: Gemini API unavailable

**Example Request:**
```bash
curl -X POST https://your-site.netlify.app/api/generate-image \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "a magical forest with glowing mushrooms"
  }'
```

**Example Success Response:**
```json
{
  "success": true,
  "image": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAA...",
  "mimeType": "image/png",
  "generatedAt": "2025-11-08T10:00:05Z"
}
```

**Example Error Response:**
```json
{
  "success": false,
  "error": {
    "code": "INVALID_PROMPT",
    "message": "Prompt is required and must be between 1-1000 characters",
    "timestamp": "2025-11-08T10:00:00Z",
    "retryable": false
  }
}
```

**Usage in JavaScript:**
```javascript
async function generateImage(prompt) {
  const response = await fetch('https://your-site.netlify.app/api/generate-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt })
  });

  const data = await response.json();

  if (data.success) {
    // Display the image
    const img = document.createElement('img');
    img.src = data.image;
    document.body.appendChild(img);
  } else {
    console.error('Error:', data.error.message);
  }
}

generateImage('a magical forest with glowing mushrooms');
```

---

### 3. Generate Music

Create an asynchronous music generation job.

**Endpoint:** `POST /generate-music`

**Request Body:**
```json
{
  "prompt": "epic battle theme",
  "mood": "epic",
  "style": "orchestral",
  "duration": 60,
  "model": "suno",
  "instrumental": false,
  "lyrics": "We fight for glory..."
}
```

**Request Schema:**
| Field | Type | Required | Constraints | Default | Description |
|-------|------|----------|-------------|---------|-------------|
| `prompt` | string | No | 0-1000 chars | - | Text description for music |
| `mood` | string | No | 0-100 chars | - | Mood (e.g., epic, calm, energetic) |
| `style` | string | No | 0-100 chars | - | Style (e.g., orchestral, electronic, rock) |
| `duration` | integer | No | 10-300 | 30 | Duration in seconds |
| `lyrics` | string | No | 0-5000 chars | - | Optional lyrics for vocal tracks |
| `model` | string | No | `suno`, `producer`, `nuro` | `suno` | AI model to use |
| `instrumental` | boolean | No | - | `false` | Generate instrumental (true) or vocal (false) |

**Response:** `202 Accepted`

```json
{
  "success": true,
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "statusUrl": "/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000",
  "estimatedTime": "60-120 seconds"
}
```

**Response Fields:**
| Field | Type | Description |
|-------|------|-------------|
| `success` | boolean | Always `true` for successful job creation |
| `jobId` | string | UUID v4 job identifier for polling |
| `statusUrl` | string | Relative URL to check job status |
| `estimatedTime` | string | Human-readable estimated completion time |

**Error Responses:**
- `400 Bad Request`: Invalid parameters
- `500 Internal Server Error`: Job creation failed

**Example Request:**
```bash
curl -X POST https://your-site.netlify.app/api/generate-music \
  -H "Content-Type: application/json" \
  -d '{
    "mood": "epic",
    "style": "orchestral",
    "duration": 60,
    "model": "suno",
    "instrumental": false
  }'
```

**Example Success Response:**
```json
{
  "success": true,
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "statusUrl": "/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000",
  "estimatedTime": "60-120 seconds"
}
```

---

### 4. Get Music Job Status

Poll for the status of a music generation job.

**Endpoint:** `GET /generate-music/status/{jobId}`

**Path Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `jobId` | string (UUID v4) | Job identifier returned from generation request |

**Response:** `200 OK`

**Status: Processing**
```json
{
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "processing",
  "progress": 45,
  "message": "Generating music..."
}
```

**Status: Completed**
```json
{
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "completed",
  "progress": 100,
  "result": {
    "type": "music",
    "url": "https://cdn.example.com/music/abc123.mp3",
    "duration": 60,
    "format": "mp3",
    "sizeBytes": 2048000
  }
}
```

**Status: Failed**
```json
{
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "failed",
  "progress": 0,
  "error": {
    "code": "API_ERROR",
    "message": "External API failed to generate music",
    "timestamp": "2025-11-08T10:05:00Z",
    "retryable": true
  }
}
```

**Response Fields:**
| Field | Type | Description |
|-------|------|-------------|
| `jobId` | string | Job identifier |
| `status` | string | `pending`, `processing`, `completed`, or `failed` |
| `progress` | integer | Completion percentage (0-100) |
| `message` | string | Optional human-readable status message |
| `result` | object | Present when `status` is `completed` |
| `error` | object | Present when `status` is `failed` |

**Result Object (Music):**
| Field | Type | Description |
|-------|------|-------------|
| `type` | string | Always `"music"` |
| `url` | string | CDN URL to download the music file |
| `duration` | number | Actual duration in seconds |
| `format` | string | Audio format: `mp3`, `wav`, or `aac` |
| `sizeBytes` | integer | File size in bytes |

**Error Responses:**
- `404 Not Found`: Job ID does not exist
- `500 Internal Server Error`: Failed to retrieve job status

**Example Request:**
```bash
curl -X GET https://your-site.netlify.app/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000
```

**Polling Example (JavaScript):**
```javascript
async function pollMusicJob(jobId) {
  const statusUrl = `https://your-site.netlify.app/api/generate-music/status/${jobId}`;

  while (true) {
    const response = await fetch(statusUrl);
    const data = await response.json();

    console.log(`Status: ${data.status}, Progress: ${data.progress}%`);

    if (data.status === 'completed') {
      console.log('Music ready:', data.result.url);
      return data.result;
    }

    if (data.status === 'failed') {
      throw new Error(data.error.message);
    }

    // Poll every 5 seconds
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}

// Usage
const jobResponse = await fetch('https://your-site.netlify.app/api/generate-music', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ mood: 'epic', style: 'orchestral', duration: 60 })
});
const { jobId } = await jobResponse.json();
const music = await pollMusicJob(jobId);
```

---

### 5. Generate Video

Create an asynchronous video generation job with optional webhook support.

**Endpoint:** `POST /generate-video`

**Request Body:**
```json
{
  "prompt": "a dragon flying over mountains at sunset",
  "duration": 5,
  "webhookUrl": "https://your-game.com/webhooks/video-complete"
}
```

**Request Schema:**
| Field | Type | Required | Constraints | Default | Description |
|-------|------|----------|-------------|---------|-------------|
| `prompt` | string | Yes | 1-1000 chars | - | Text description of the video |
| `duration` | integer | No | 1-60 | 5 | Video duration in seconds |
| `webhookUrl` | string (URI) | No | Valid URL | - | Optional URL to receive completion notification |

**Response:** `202 Accepted`

```json
{
  "success": true,
  "jobId": "660f9511-f39c-52e5-b827-557766551111",
  "statusUrl": "/api/generate-video/status/660f9511-f39c-52e5-b827-557766551111",
  "estimatedTime": "120-300 seconds"
}
```

**Response Fields:**
| Field | Type | Description |
|-------|------|-------------|
| `success` | boolean | Always `true` for successful job creation |
| `jobId` | string | UUID v4 job identifier for polling |
| `statusUrl` | string | Relative URL to check job status |
| `estimatedTime` | string | Human-readable estimated completion time |

**Webhook Payload (sent to `webhookUrl` when complete):**
```json
{
  "jobId": "660f9511-f39c-52e5-b827-557766551111",
  "status": "completed",
  "result": {
    "type": "video",
    "url": "https://cdn.example.com/video/xyz789.mp4",
    "duration": 5,
    "format": "mp4",
    "resolution": "1024x576",
    "sizeBytes": 5242880
  }
}
```

**Error Responses:**
- `400 Bad Request`: Invalid prompt or parameters
- `500 Internal Server Error`: Job creation failed

**Example Request:**
```bash
curl -X POST https://your-site.netlify.app/api/generate-video \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "a dragon flying over mountains at sunset",
    "duration": 5,
    "webhookUrl": "https://your-game.com/webhooks/video-complete"
  }'
```

**Example Success Response:**
```json
{
  "success": true,
  "jobId": "660f9511-f39c-52e5-b827-557766551111",
  "statusUrl": "/api/generate-video/status/660f9511-f39c-52e5-b827-557766551111",
  "estimatedTime": "120-300 seconds"
}
```

---

### 6. Get Video Job Status

Poll for the status of a video generation job.

**Endpoint:** `GET /generate-video/status/{jobId}`

**Path Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `jobId` | string (UUID v4) | Job identifier returned from generation request |

**Response:** `200 OK`

**Status: Processing**
```json
{
  "jobId": "660f9511-f39c-52e5-b827-557766551111",
  "status": "processing",
  "progress": 30,
  "message": "Rendering video frames..."
}
```

**Status: Completed**
```json
{
  "jobId": "660f9511-f39c-52e5-b827-557766551111",
  "status": "completed",
  "progress": 100,
  "result": {
    "type": "video",
    "url": "https://cdn.example.com/video/xyz789.mp4",
    "duration": 5,
    "format": "mp4",
    "resolution": "1024x576",
    "sizeBytes": 5242880
  }
}
```

**Response Fields:**
| Field | Type | Description |
|-------|------|-------------|
| `jobId` | string | Job identifier |
| `status` | string | `pending`, `processing`, `completed`, or `failed` |
| `progress` | integer | Completion percentage (0-100) |
| `message` | string | Optional human-readable status message |
| `result` | object | Present when `status` is `completed` |
| `error` | object | Present when `status` is `failed` |

**Result Object (Video):**
| Field | Type | Description |
|-------|------|-------------|
| `type` | string | Always `"video"` |
| `url` | string | CDN URL to download the video file |
| `duration` | number | Actual duration in seconds |
| `format` | string | Video format: `mp4`, `webm`, or `mov` |
| `resolution` | string | Video resolution (e.g., `"1024x576"`) |
| `sizeBytes` | integer | File size in bytes |

**Error Responses:**
- `404 Not Found`: Job ID does not exist
- `500 Internal Server Error`: Failed to retrieve job status

**Example Request:**
```bash
curl -X GET https://your-site.netlify.app/api/generate-video/status/660f9511-f39c-52e5-b827-557766551111
```

**Polling Example (JavaScript):**
```javascript
async function pollVideoJob(jobId) {
  const statusUrl = `https://your-site.netlify.app/api/generate-video/status/${jobId}`;

  while (true) {
    const response = await fetch(statusUrl);
    const data = await response.json();

    console.log(`Status: ${data.status}, Progress: ${data.progress}%`);

    if (data.status === 'completed') {
      console.log('Video ready:', data.result.url);
      return data.result;
    }

    if (data.status === 'failed') {
      throw new Error(data.error.message);
    }

    // Poll every 10 seconds
    await new Promise(resolve => setTimeout(resolve, 10000));
  }
}

// Usage with webhook
const jobResponse = await fetch('https://your-site.netlify.app/api/generate-video', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    prompt: 'a dragon flying over mountains at sunset',
    duration: 5,
    webhookUrl: 'https://your-game.com/webhooks/video-complete'
  })
});
const { jobId } = await jobResponse.json();

// Option 1: Poll for status
const video = await pollVideoJob(jobId);

// Option 2: Wait for webhook callback (no polling needed)
```

---

## Job Status Flow

### Music and Video Generation

Both music and video generation follow an asynchronous pattern:

1. **Create Job**: `POST /generate-{music|video}` returns a `jobId`
2. **Poll Status**: `GET /generate-{music|video}/status/{jobId}` until complete
3. **Retrieve Result**: Download media from `result.url` when `status` is `completed`

**Job Status Lifecycle:**

```
pending → processing → completed
                     ↘ failed
```

**Recommended Polling Intervals:**
- **Music**: Poll every 5 seconds (typical generation: 60-120 seconds)
- **Video**: Poll every 10 seconds (typical generation: 120-300 seconds)

**Best Practices:**
1. Store `jobId` for later retrieval
2. Implement exponential backoff for long-running jobs
3. Handle `failed` status gracefully with retry logic
4. Clean up jobs after downloading media
5. For video, use webhooks instead of polling when possible

---

## Unity C# Integration Examples

### Image Generation (Synchronous)

```csharp
using UnityEngine;
using UnityEngine.Networking;
using System.Collections;
using System.Text;

public class AIImageGenerator : MonoBehaviour
{
    private const string API_BASE_URL = "https://your-site.netlify.app/api";

    public IEnumerator GenerateImage(string prompt, System.Action<Texture2D> onSuccess, System.Action<string> onError)
    {
        var requestData = new { prompt = prompt };
        string jsonData = JsonUtility.ToJson(requestData);

        using (UnityWebRequest request = new UnityWebRequest($"{API_BASE_URL}/generate-image", "POST"))
        {
            byte[] bodyRaw = Encoding.UTF8.GetBytes(jsonData);
            request.uploadHandler = new UploadHandlerRaw(bodyRaw);
            request.downloadHandler = new DownloadHandlerBuffer();
            request.SetRequestHeader("Content-Type", "application/json");

            yield return request.SendWebRequest();

            if (request.result == UnityWebRequest.Result.Success)
            {
                var response = JsonUtility.FromJson<ImageResponse>(request.downloadHandler.text);

                // Decode base64 image
                string base64Data = response.image.Split(',')[1];
                byte[] imageBytes = System.Convert.FromBase64String(base64Data);

                Texture2D texture = new Texture2D(2, 2);
                texture.LoadImage(imageBytes);

                onSuccess?.Invoke(texture);
            }
            else
            {
                onError?.Invoke($"Error: {request.error}");
            }
        }
    }

    [System.Serializable]
    private class ImageResponse
    {
        public bool success;
        public string image;
        public string mimeType;
    }
}

// Usage:
// StartCoroutine(GenerateImage("a magical forest", OnImageGenerated, OnError));
```

### Music Generation (Asynchronous with Polling)

```csharp
using UnityEngine;
using UnityEngine.Networking;
using System.Collections;
using System.Text;

public class AIMusicGenerator : MonoBehaviour
{
    private const string API_BASE_URL = "https://your-site.netlify.app/api";

    public IEnumerator GenerateMusic(MusicRequest musicRequest, System.Action<string> onSuccess, System.Action<string> onError)
    {
        // Step 1: Create job
        string jsonData = JsonUtility.ToJson(musicRequest);
        string jobId = null;

        using (UnityWebRequest request = new UnityWebRequest($"{API_BASE_URL}/generate-music", "POST"))
        {
            byte[] bodyRaw = Encoding.UTF8.GetBytes(jsonData);
            request.uploadHandler = new UploadHandlerRaw(bodyRaw);
            request.downloadHandler = new DownloadHandlerBuffer();
            request.SetRequestHeader("Content-Type", "application/json");

            yield return request.SendWebRequest();

            if (request.result != UnityWebRequest.Result.Success)
            {
                onError?.Invoke($"Failed to create job: {request.error}");
                yield break;
            }

            var jobResponse = JsonUtility.FromJson<JobCreatedResponse>(request.downloadHandler.text);
            jobId = jobResponse.jobId;
        }

        // Step 2: Poll for status
        yield return PollJobStatus($"{API_BASE_URL}/generate-music/status/{jobId}", onSuccess, onError);
    }

    private IEnumerator PollJobStatus(string statusUrl, System.Action<string> onSuccess, System.Action<string> onError)
    {
        while (true)
        {
            using (UnityWebRequest request = UnityWebRequest.Get(statusUrl))
            {
                yield return request.SendWebRequest();

                if (request.result != UnityWebRequest.Result.Success)
                {
                    onError?.Invoke($"Failed to check status: {request.error}");
                    yield break;
                }

                var statusResponse = JsonUtility.FromJson<JobStatusResponse>(request.downloadHandler.text);

                if (statusResponse.status == "completed")
                {
                    onSuccess?.Invoke(statusResponse.result.url);
                    yield break;
                }
                else if (statusResponse.status == "failed")
                {
                    onError?.Invoke($"Generation failed: {statusResponse.error.message}");
                    yield break;
                }

                // Wait 5 seconds before next poll
                yield return new WaitForSeconds(5f);
            }
        }
    }

    [System.Serializable]
    public class MusicRequest
    {
        public string mood;
        public string style;
        public int duration;
        public string model;
        public bool instrumental;
    }

    [System.Serializable]
    private class JobCreatedResponse
    {
        public bool success;
        public string jobId;
        public string statusUrl;
    }

    [System.Serializable]
    private class JobStatusResponse
    {
        public string jobId;
        public string status;
        public int progress;
        public MusicResult result;
        public ErrorDetails error;
    }

    [System.Serializable]
    private class MusicResult
    {
        public string type;
        public string url;
        public float duration;
        public string format;
    }

    [System.Serializable]
    private class ErrorDetails
    {
        public string code;
        public string message;
    }
}

// Usage:
// var request = new MusicRequest { mood = "epic", style = "orchestral", duration = 60, model = "suno", instrumental = false };
// StartCoroutine(GenerateMusic(request, OnMusicReady, OnError));
```

### Video Generation (Asynchronous with Polling)

```csharp
using UnityEngine;
using UnityEngine.Networking;
using System.Collections;
using System.Text;

public class AIVideoGenerator : MonoBehaviour
{
    private const string API_BASE_URL = "https://your-site.netlify.app/api";

    public IEnumerator GenerateVideo(VideoRequest videoRequest, System.Action<string> onSuccess, System.Action<string> onError)
    {
        // Step 1: Create job
        string jsonData = JsonUtility.ToJson(videoRequest);
        string jobId = null;

        using (UnityWebRequest request = new UnityWebRequest($"{API_BASE_URL}/generate-video", "POST"))
        {
            byte[] bodyRaw = Encoding.UTF8.GetBytes(jsonData);
            request.uploadHandler = new UploadHandlerRaw(bodyRaw);
            request.downloadHandler = new DownloadHandlerBuffer();
            request.SetRequestHeader("Content-Type", "application/json");

            yield return request.SendWebRequest();

            if (request.result != UnityWebRequest.Result.Success)
            {
                onError?.Invoke($"Failed to create job: {request.error}");
                yield break;
            }

            var jobResponse = JsonUtility.FromJson<JobCreatedResponse>(request.downloadHandler.text);
            jobId = jobResponse.jobId;
        }

        // Step 2: Poll for status
        yield return PollJobStatus($"{API_BASE_URL}/generate-video/status/{jobId}", onSuccess, onError);
    }

    private IEnumerator PollJobStatus(string statusUrl, System.Action<string> onSuccess, System.Action<string> onError)
    {
        while (true)
        {
            using (UnityWebRequest request = UnityWebRequest.Get(statusUrl))
            {
                yield return request.SendWebRequest();

                if (request.result != UnityWebRequest.Result.Success)
                {
                    onError?.Invoke($"Failed to check status: {request.error}");
                    yield break;
                }

                var statusResponse = JsonUtility.FromJson<JobStatusResponse>(request.downloadHandler.text);

                if (statusResponse.status == "completed")
                {
                    onSuccess?.Invoke(statusResponse.result.url);
                    yield break;
                }
                else if (statusResponse.status == "failed")
                {
                    onError?.Invoke($"Generation failed: {statusResponse.error.message}");
                    yield break;
                }

                // Wait 10 seconds before next poll
                yield return new WaitForSeconds(10f);
            }
        }
    }

    [System.Serializable]
    public class VideoRequest
    {
        public string prompt;
        public int duration;
        public string webhookUrl; // Optional
    }

    [System.Serializable]
    private class JobCreatedResponse
    {
        public bool success;
        public string jobId;
        public string statusUrl;
    }

    [System.Serializable]
    private class JobStatusResponse
    {
        public string jobId;
        public string status;
        public int progress;
        public VideoResult result;
        public ErrorDetails error;
    }

    [System.Serializable]
    private class VideoResult
    {
        public string type;
        public string url;
        public float duration;
        public string format;
        public string resolution;
    }

    [System.Serializable]
    private class ErrorDetails
    {
        public string code;
        public string message;
    }
}

// Usage:
// var request = new VideoRequest { prompt = "a dragon flying", duration = 5 };
// StartCoroutine(GenerateVideo(request, OnVideoReady, OnError));
```

---

## Best Practices

### Error Handling

1. **Always check `success` field** in responses
2. **Use `retryable` field** to determine if retry is appropriate
3. **Respect `retryAfter`** header for rate limits
4. **Log error codes** for debugging
5. **Handle network failures gracefully**

### Polling Strategies

1. **Use appropriate intervals**:
   - Music: 5 seconds
   - Video: 10 seconds
2. **Implement exponential backoff** for long jobs
3. **Set maximum poll attempts** to avoid infinite loops
4. **Consider webhooks** for video to eliminate polling

### Performance Optimization

1. **Reuse base64 images** - cache generated images
2. **Download media files once** - don't repeatedly poll completed jobs
3. **Clean up completed jobs** - delete from storage after download
4. **Use compression** - request smaller image formats when possible

### Security

1. **Validate user input** before sending to API
2. **Sanitize prompts** to prevent injection attacks
3. **Don't expose API keys** in client code
4. **Use HTTPS** in production
5. **Implement rate limiting** on your side

---

## Troubleshooting

### Common Issues

**Issue**: `INVALID_PROMPT` error
**Solution**: Ensure prompt is 1-1000 characters and not empty

**Issue**: `SERVICE_UNAVAILABLE` error
**Solution**: Retry after waiting (check `retryAfter` field). External API may be down.

**Issue**: Job stuck in `processing` state
**Solution**: Continue polling. Some generations take longer. Check `estimatedTime`.

**Issue**: `JOB_NOT_FOUND` error
**Solution**: Job may have expired (default TTL: 24 hours). Create a new job.

**Issue**: Base64 image not displaying
**Solution**: Ensure you're using the full data URL including `data:image/png;base64,` prefix

**Issue**: CORS errors in browser
**Solution**: API has CORS enabled. Check browser console for specific errors.

---

## API Limits

### Current Limits

- **Prompt Length**: 1-1000 characters
- **Music Duration**: 10-300 seconds
- **Video Duration**: 1-60 seconds
- **Job TTL**: 24 hours
- **Request Timeout**: 30 seconds (image), 60 seconds (job creation)

### Future Limits (Planned)

- **Rate Limiting**: 10 requests/minute per IP
- **API Key Required**: For authentication and tracking
- **Quota System**: Per-user/per-key limits

---

## Support

For issues, questions, or feature requests:

- **GitHub**: https://github.com/YourOrg/MagicWordsAPI
- **Documentation**: See `/docs` folder in repository
- **OpenAPI Spec**: `.specify/memory/002-ai-media-generation-api/contracts/openapi.yaml`

---

## Changelog

### Version 1.0.0 (2025-11-08)

- Initial release
- Image generation via Gemini API
- Music generation via AI Music API
- Video generation via fal.ai
- Health check endpoint
- Job polling system
- CORS support
- Comprehensive error handling
