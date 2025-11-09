# Quickstart Guide: AI Media Generation API

**Last Updated**: 2025-11-08
**Target Audience**: Game developers integrating AI media generation into Unity games

---

## Overview

This guide will help you get started with the AI Media Generation API in under 15 minutes. You'll learn how to:

1. Set up the API locally for development
2. Generate your first image
3. Create async music and video generation jobs
4. Integrate endpoints into Unity games

---

## Prerequisites

- **Node.js**: v18 or higher ([Download](https://nodejs.org/))
- **npm**: Comes with Node.js
- **Netlify CLI**: For local development
- **API Keys**:
  - Google Gemini API key ([Get one](https://ai.google.dev/))
  - AI Music API key ([Sign up](https://aimusicapi.ai/))
  - fal.ai API key ([Get started](https://fal.ai/))

---

## Step 1: Clone and Install (2 minutes)

```bash
# Clone the repository
git clone https://github.com/YourOrg/MagicWordsAPI.git
cd MagicWordsAPI

# Install dependencies
npm install

# Install Netlify CLI globally (if not already installed)
npm install -g netlify-cli
```

---

## Step 2: Configure Environment Variables (3 minutes)

Create a `.env` file in the project root:

```bash
# .env file
GEMINI_API_KEY=your_gemini_api_key_here
AI_MUSIC_API_KEY=your_ai_music_api_key_here
FAL_AI_API_KEY=your_fal_ai_api_key_here
```

**Important**: Never commit `.env` to version control! It's already in `.gitignore`.

**For Netlify Deployment**: Set these environment variables in your Netlify dashboard:
1. Go to Site Settings → Build & Deploy → Environment
2. Add each variable
3. Redeploy your site

---

## Step 3: Start Local Development Server (1 minute)

```bash
# Start Netlify Dev server
netlify dev
```

The API will be available at: `http://localhost:8888/api`

**Test the health endpoint**:
```bash
curl http://localhost:8888/api/health
```

Expected response:
```json
{
  "status": "healthy",
  "services": {
    "gemini": { "status": "ok" },
    "aiMusic": { "status": "ok" },
    "falAi": { "status": "ok" }
  },
  "timestamp": "2025-11-08T10:00:00Z"
}
```

---

## Step 4: Generate Your First Image (2 minutes)

### Using cURL

```bash
curl -X POST http://localhost:8888/api/generate-image \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "a magical forest with glowing mushrooms"
  }'
```

### Using JavaScript/Fetch

```javascript
const response = await fetch('http://localhost:8888/api/generate-image', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    prompt: 'a magical forest with glowing mushrooms'
  })
});

const data = await response.json();
console.log('Image generated:', data.image); // Base64 data URL
```

### Response

```json
{
  "success": true,
  "image": "data:image/png;base64,iVBORw0KGgoAAAANS...",
  "mimeType": "image/png",
  "generatedAt": "2025-11-08T10:00:05Z"
}
```

**Display the image in HTML**:
```html
<img src="data:image/png;base64,iVBORw0KGgoAAAANS..." alt="Generated" />
```

---

## Step 5: Generate Music (Async Pattern) (3 minutes)

Music generation takes 60-120 seconds, so it uses an asynchronous job pattern.

### Create the Job

```bash
curl -X POST http://localhost:8888/api/generate-music \
  -H "Content-Type: application/json" \
  -d '{
    "mood": "epic",
    "style": "orchestral",
    "duration": 60,
    "model": "suno",
    "instrumental": false
  }'
```

### Response (Job Created)

```json
{
  "success": true,
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "statusUrl": "/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000",
  "estimatedTime": "60-120 seconds"
}
```

### Poll for Status

```bash
# Replace {jobId} with the actual job ID
curl http://localhost:8888/api/generate-music/status/550e8400-e29b-41d4-a716-446655440000
```

### Response (In Progress)

```json
{
  "jobId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "processing",
  "progress": 45,
  "message": "Generating music..."
}
```

### Response (Completed)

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

### JavaScript Polling Example

```javascript
async function generateMusic(params) {
  // Step 1: Create job
  const createResponse = await fetch('http://localhost:8888/api/generate-music', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  const { jobId, statusUrl } = await createResponse.json();

  // Step 2: Poll for completion
  while (true) {
    await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds

    const statusResponse = await fetch(`http://localhost:8888${statusUrl}`);
    const status = await statusResponse.json();

    console.log(`Progress: ${status.progress}%`);

    if (status.status === 'completed') {
      console.log('Music ready!', status.result.url);
      return status.result;
    }

    if (status.status === 'failed') {
      throw new Error(`Generation failed: ${status.error.message}`);
    }
  }
}

// Usage
const music = await generateMusic({
  mood: 'epic',
  style: 'orchestral',
  duration: 60
});
```

---

## Step 6: Generate Video (Async with Webhook) (4 minutes)

Video generation is similar to music but supports optional webhooks for notifications.

### Create the Job (with Webhook)

```bash
curl -X POST http://localhost:8888/api/generate-video \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "a dragon flying over mountains at sunset",
    "duration": 5,
    "webhookUrl": "https://your-game.com/webhooks/video-complete"
  }'
```

### Response

```json
{
  "success": true,
  "jobId": "660f9511-f39c-52e5-b827-557766551111",
  "statusUrl": "/api/generate-video/status/660f9511-f39c-52e5-b827-557766551111",
  "estimatedTime": "120-300 seconds"
}
```

### Webhook Payload (Sent to Your Endpoint)

When the job completes, the API sends a POST request to your `webhookUrl`:

```json
{
  "jobId": "660f9511-f39c-52e5-b827-557766551111",
  "status": "completed",
  "result": {
    "type": "video",
    "url": "https://cdn.example.com/video/xyz789.mp4",
    "duration": 5,
    "format": "mp4",
    "resolution": "1024x576"
  }
}
```

### Polling (Alternative to Webhook)

```bash
curl http://localhost:8888/api/generate-video/status/660f9511-f39c-52e5-b827-557766551111
```

---

## Step 7: Test the UI (1 minute)

Open the testing UI in your browser:

```
http://localhost:8888/
```

You'll see three tabs:
1. **Image**: Enter a prompt and generate images instantly
2. **Music**: Configure mood, style, duration; watch progress bar
3. **Video**: Enter a prompt and duration; poll for completion

This UI is perfect for testing before Unity integration!

---

## Unity Integration Example

### C# HTTP Client for Image Generation

```csharp
using System;
using System.Collections;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

public class AIMediaGenerator : MonoBehaviour
{
    private const string API_BASE_URL = "https://your-site.netlify.app/api";

    [System.Serializable]
    public class ImageRequest
    {
        public string prompt;
    }

    [System.Serializable]
    public class ImageResponse
    {
        public bool success;
        public string image; // Base64 data URL
        public string mimeType;
        public string generatedAt;
    }

    public IEnumerator GenerateImage(string prompt, Action<Texture2D> onSuccess, Action<string> onError)
    {
        var request = new ImageRequest { prompt = prompt };
        string json = JsonUtility.ToJson(request);

        using (UnityWebRequest www = UnityWebRequest.Post($"{API_BASE_URL}/generate-image", json, "application/json"))
        {
            yield return www.SendWebRequest();

            if (www.result != UnityWebRequest.Result.Success)
            {
                onError?.Invoke(www.error);
                yield break;
            }

            var response = JsonUtility.FromJson<ImageResponse>(www.downloadHandler.text);

            if (response.success)
            {
                // Decode base64 to texture
                string base64Data = response.image.Split(',')[1]; // Remove "data:image/png;base64," prefix
                byte[] imageBytes = Convert.FromBase64String(base64Data);

                Texture2D texture = new Texture2D(2, 2);
                texture.LoadImage(imageBytes);

                onSuccess?.Invoke(texture);
            }
            else
            {
                onError?.Invoke("Image generation failed");
            }
        }
    }
}
```

### Usage in Unity

```csharp
public class GameAIBot : MonoBehaviour
{
    private AIMediaGenerator mediaGenerator;

    void Start()
    {
        mediaGenerator = GetComponent<AIMediaGenerator>();
    }

    public void RequestImage(string prompt)
    {
        StartCoroutine(mediaGenerator.GenerateImage(
            prompt,
            onSuccess: (texture) => {
                // Apply texture to sprite or material
                GetComponent<SpriteRenderer>().sprite = Sprite.Create(
                    texture,
                    new Rect(0, 0, texture.width, texture.height),
                    new Vector2(0.5f, 0.5f)
                );
            },
            onError: (error) => {
                Debug.LogError($"Failed to generate image: {error}");
            }
        ));
    }
}
```

---

## Common Issues & Solutions

### Issue: "Invalid API Key" Error

**Solution**: Check that your `.env` file has the correct API keys and restart `netlify dev`.

### Issue: Image Generation Times Out

**Solution**: Gemini API might be slow. The function has a 30-second timeout. If it consistently fails, check your network or API quota.

### Issue: Music/Video Jobs Stay "Pending"

**Solution**:
- Verify AI Music API and fal.ai credentials
- Check the console logs for errors
- Ensure the APIs support your subscription tier

### Issue: CORS Error in Unity

**Solution**: Netlify Functions automatically handle CORS. Ensure you're using `UnityWebRequest` (not `HttpClient` which has different CORS handling).

### Issue: Base64 Image Too Large

**Solution**: Images from Gemini are typically <2MB. If you hit the 6MB limit, consider returning a URL instead (requires CDN setup).

---

## Next Steps

1. **Deploy to Netlify**:
   ```bash
   netlify deploy --prod
   ```

2. **Monitor Usage**: Check Netlify dashboard for function invocations and errors

3. **Add Authentication**: Implement API key validation for production use

4. **Implement Caching**: Cache repeated prompts to save costs

5. **Read the Full Documentation**:
   - API Contracts: `contracts/openapi.yaml`
   - Data Model: `data-model.md`
   - Research: `research.md`

---

## API Endpoints Summary

| Endpoint | Method | Type | Purpose |
|----------|--------|------|---------|
| `/api/health` | GET | Sync | Health check |
| `/api/generate-image` | POST | Sync | Generate image (3-8s) |
| `/api/generate-music` | POST | Async | Create music job |
| `/api/generate-music/status/:jobId` | GET | Sync | Poll music status |
| `/api/generate-video` | POST | Async | Create video job |
| `/api/generate-video/status/:jobId` | GET | Sync | Poll video status |

---

## Support

- **Documentation**: See `README.md` in the project root
- **Issues**: https://github.com/YourOrg/MagicWordsAPI/issues
- **API Reference**: `contracts/openapi.yaml` (import into Postman/Insomnia)

---

**Happy Generating! 🎨🎵🎬**
