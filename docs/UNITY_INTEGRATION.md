# Unity C# Integration Guide

**Last Updated**: 2025-11-08
**Target Audience**: Unity game developers integrating AI Media Generation API
**Unity Versions**: 2020.3 LTS and later
**API Documentation**: See [README.md](../README.md) and [Quickstart Guide](../.specify/memory/002-ai-media-generation-api/quickstart.md)

---

## Table of Contents

1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Installation](#installation)
4. [Core API Client](#core-api-client)
5. [Image Generation](#image-generation)
6. [Music Generation (Async)](#music-generation-async)
7. [Video Generation (Async)](#video-generation-async)
8. [Health Check](#health-check)
9. [Error Handling](#error-handling)
10. [Displaying Results](#displaying-results)
11. [Best Practices](#best-practices)
12. [Troubleshooting](#troubleshooting)

---

## Overview

This guide provides complete C# code examples for integrating the AI Media Generation API into Unity games. You'll learn how to:

- Call synchronous endpoints (image generation)
- Handle asynchronous operations (music and video generation)
- Poll job status with progress feedback
- Handle errors gracefully
- Display generated media (images, audio, video) in Unity scenes

**API Patterns**:
- **Synchronous**: Image generation returns immediately (3-8 seconds)
- **Asynchronous**: Music/Video generation returns job ID, poll for status until complete (60-300 seconds)

---

## Prerequisites

### API Setup

1. **Deploy the API**: Follow the [Quickstart Guide](../.specify/memory/002-ai-media-generation-api/quickstart.md) to deploy to Netlify
2. **Get your API URL**: e.g., `https://your-site.netlify.app/api`
3. **Configure API Keys**: Set environment variables in Netlify dashboard

### Unity Setup

- **Unity Version**: 2020.3 LTS or later
- **Scripting Backend**: Mono or IL2CPP
- **API Compatibility**: .NET Standard 2.1 or .NET 4.x
- **Required Namespaces**:
  - `UnityEngine.Networking` (for UnityWebRequest)
  - `System.Collections` (for Coroutines)
  - `System` (for Convert, Action delegates)

### Optional Dependencies

- **JSON Utility**: Unity's built-in `JsonUtility` (included in examples)
- **Alternative**: Newtonsoft JSON for more complex scenarios
- **Audio/Video Codecs**: Unity's built-in support for MP3, MP4, WebM

---

## Installation

### Step 1: Create Scripts Folder

```bash
# In your Unity project
Assets/
  Scripts/
    AIMediaGeneration/
      AIMediaClient.cs        # Core API client
      AIMediaTypes.cs         # Data structures
      AIMediaExample.cs       # Usage examples
```

### Step 2: Copy Code Examples

Copy the code examples from this document into your Unity project scripts.

### Step 3: Configure API URL

In Unity Editor, create a ScriptableObject or set the API URL in your scripts:

```csharp
public const string API_BASE_URL = "https://your-site.netlify.app/api";
```

---

## Core API Client

### Data Structures (AIMediaTypes.cs)

```csharp
using System;
using UnityEngine;

namespace AIMediaGeneration
{
    // ===== Request Types =====

    [Serializable]
    public class ImageRequest
    {
        public string prompt;
    }

    [Serializable]
    public class MusicRequest
    {
        public string prompt;      // Optional description
        public string mood;        // e.g., "epic", "calm", "energetic"
        public string style;       // e.g., "orchestral", "electronic"
        public int duration = 30;  // Seconds (default 30)
        public string model = "suno"; // "suno", "producer", or "nuro"
        public bool instrumental = false;
        public string lyrics;      // Optional lyrics
    }

    [Serializable]
    public class VideoRequest
    {
        public string prompt;
        public int duration = 5;   // Seconds (default 5)
        public string webhookUrl;  // Optional webhook callback
    }

    // ===== Response Types =====

    [Serializable]
    public class ImageResponse
    {
        public bool success;
        public string image;       // Base64 data URL
        public string mimeType;    // e.g., "image/png"
        public string generatedAt; // ISO 8601 timestamp
    }

    [Serializable]
    public class JobCreatedResponse
    {
        public bool success;
        public string jobId;       // UUID
        public string statusUrl;   // URL to poll for status
        public string estimatedTime; // e.g., "60-120 seconds"
    }

    [Serializable]
    public class JobStatusResponse
    {
        public string jobId;
        public string status;      // "pending", "processing", "completed", "failed"
        public int progress;       // 0-100
        public string message;     // Human-readable status
        public GenerationResult result; // Present when completed
        public ErrorDetails error; // Present when failed
    }

    [Serializable]
    public class GenerationResult
    {
        public string type;        // "music" or "video"
        public string url;         // CDN URL to download file
        public int duration;       // Actual duration in seconds
        public string format;      // File format (mp3, mp4, etc.)
        public string resolution;  // For video: "1024x576"
        public long sizeBytes;     // File size
    }

    [Serializable]
    public class ErrorResponse
    {
        public bool success;
        public ErrorDetails error;
    }

    [Serializable]
    public class ErrorDetails
    {
        public string code;        // e.g., "INVALID_PROMPT", "API_ERROR"
        public string message;     // Human-readable error
        public string timestamp;   // ISO 8601
        public bool retryable;     // True if client should retry
        public int retryAfter;     // Seconds to wait before retry
    }

    [Serializable]
    public class HealthCheckResponse
    {
        public string status;      // "healthy", "degraded", "unhealthy"
        public Services services;
        public string timestamp;
    }

    [Serializable]
    public class Services
    {
        public ServiceHealth gemini;
        public ServiceHealth aiMusic;
        public ServiceHealth falAi;
    }

    [Serializable]
    public class ServiceHealth
    {
        public string status;      // "ok", "error", "unknown"
        public int latency;        // Response time in ms
        public string lastChecked;
        public string error;
    }
}
```

---

## Image Generation

### Synchronous Image Generation (AIMediaClient.cs)

```csharp
using System;
using System.Collections;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;
using AIMediaGeneration;

public class AIMediaClient : MonoBehaviour
{
    private const string API_BASE_URL = "https://your-site.netlify.app/api";

    /// <summary>
    /// Generate an image synchronously (returns in 3-8 seconds)
    /// </summary>
    /// <param name="prompt">Text description of the image</param>
    /// <param name="onSuccess">Callback with generated Texture2D</param>
    /// <param name="onError">Callback with error message</param>
    public IEnumerator GenerateImage(
        string prompt,
        Action<Texture2D> onSuccess,
        Action<string> onError)
    {
        // Validate prompt
        if (string.IsNullOrEmpty(prompt))
        {
            onError?.Invoke("Prompt cannot be empty");
            yield break;
        }

        if (prompt.Length > 1000)
        {
            onError?.Invoke("Prompt must be 1000 characters or less");
            yield break;
        }

        // Create request body
        var request = new ImageRequest { prompt = prompt };
        string json = JsonUtility.ToJson(request);
        byte[] bodyRaw = Encoding.UTF8.GetBytes(json);

        // Create UnityWebRequest
        using (UnityWebRequest www = new UnityWebRequest(
            $"{API_BASE_URL}/generate-image",
            "POST"))
        {
            www.uploadHandler = new UploadHandlerRaw(bodyRaw);
            www.downloadHandler = new DownloadHandlerBuffer();
            www.SetRequestHeader("Content-Type", "application/json");
            www.timeout = 30; // 30 second timeout

            // Send request
            yield return www.SendWebRequest();

            // Handle network/HTTP errors
            if (www.result != UnityWebRequest.Result.Success)
            {
                HandleHttpError(www, onError);
                yield break;
            }

            // Parse response
            try
            {
                var response = JsonUtility.FromJson<ImageResponse>(www.downloadHandler.text);

                if (response.success)
                {
                    // Decode base64 to texture
                    Texture2D texture = DecodeBase64ToTexture(response.image);
                    onSuccess?.Invoke(texture);
                }
                else
                {
                    onError?.Invoke("Image generation failed");
                }
            }
            catch (Exception ex)
            {
                onError?.Invoke($"Failed to parse response: {ex.Message}");
            }
        }
    }

    /// <summary>
    /// Decode base64 data URL to Texture2D
    /// </summary>
    private Texture2D DecodeBase64ToTexture(string dataUrl)
    {
        // Remove "data:image/png;base64," prefix
        string base64Data = dataUrl.Split(',')[1];
        byte[] imageBytes = Convert.FromBase64String(base64Data);

        // Create texture from bytes
        Texture2D texture = new Texture2D(2, 2);
        texture.LoadImage(imageBytes); // Auto-resizes texture

        return texture;
    }

    /// <summary>
    /// Handle HTTP errors and invoke error callback
    /// </summary>
    private void HandleHttpError(UnityWebRequest www, Action<string> onError)
    {
        try
        {
            var errorResponse = JsonUtility.FromJson<ErrorResponse>(www.downloadHandler.text);
            string errorMsg = $"[{errorResponse.error.code}] {errorResponse.error.message}";
            onError?.Invoke(errorMsg);
        }
        catch
        {
            // Fallback if error response parsing fails
            onError?.Invoke($"HTTP Error {www.responseCode}: {www.error}");
        }
    }
}
```

### Usage Example: Generate and Display Image

```csharp
using UnityEngine;
using UnityEngine.UI;

public class ImageGeneratorExample : MonoBehaviour
{
    [SerializeField] private InputField promptInput;
    [SerializeField] private Button generateButton;
    [SerializeField] private RawImage displayImage;
    [SerializeField] private Text statusText;

    private AIMediaClient apiClient;

    void Start()
    {
        apiClient = gameObject.AddComponent<AIMediaClient>();
        generateButton.onClick.AddListener(OnGenerateClicked);
    }

    void OnGenerateClicked()
    {
        string prompt = promptInput.text;

        if (string.IsNullOrEmpty(prompt))
        {
            statusText.text = "Please enter a prompt";
            return;
        }

        // Disable button and show loading state
        generateButton.interactable = false;
        statusText.text = "Generating image...";

        StartCoroutine(apiClient.GenerateImage(
            prompt,
            onSuccess: (texture) => {
                // Display texture
                displayImage.texture = texture;
                displayImage.gameObject.SetActive(true);

                statusText.text = "Image generated successfully!";
                generateButton.interactable = true;
            },
            onError: (error) => {
                statusText.text = $"Error: {error}";
                generateButton.interactable = true;
                Debug.LogError($"Image generation failed: {error}");
            }
        ));
    }
}
```

### Usage Example: Apply Image to 3D Object

```csharp
using UnityEngine;

public class DynamicTextureBot : MonoBehaviour
{
    private AIMediaClient apiClient;
    private MeshRenderer meshRenderer;

    void Start()
    {
        apiClient = gameObject.AddComponent<AIMediaClient>();
        meshRenderer = GetComponent<MeshRenderer>();
    }

    public void GenerateAndApplyTexture(string prompt)
    {
        StartCoroutine(apiClient.GenerateImage(
            prompt,
            onSuccess: (texture) => {
                // Create new material with generated texture
                Material newMaterial = new Material(Shader.Find("Standard"));
                newMaterial.mainTexture = texture;
                meshRenderer.material = newMaterial;

                Debug.Log("Texture applied to 3D object!");
            },
            onError: (error) => {
                Debug.LogError($"Failed to generate texture: {error}");
            }
        ));
    }
}
```

---

## Music Generation (Async)

### Async Music Generation with Polling

```csharp
using System.Collections;
using UnityEngine;
using UnityEngine.Networking;
using AIMediaGeneration;

public partial class AIMediaClient : MonoBehaviour
{
    /// <summary>
    /// Generate music asynchronously (60-120 seconds)
    /// Automatically polls job status until complete
    /// </summary>
    /// <param name="request">Music generation parameters</param>
    /// <param name="onProgress">Callback with progress percentage (0-100)</param>
    /// <param name="onSuccess">Callback with music URL and metadata</param>
    /// <param name="onError">Callback with error message</param>
    public IEnumerator GenerateMusic(
        MusicRequest request,
        Action<int> onProgress,
        Action<GenerationResult> onSuccess,
        Action<string> onError)
    {
        // Step 1: Create music generation job
        string jobId = null;
        string statusUrl = null;

        yield return CreateMusicJob(request,
            (id, url) => {
                jobId = id;
                statusUrl = url;
            },
            onError);

        if (jobId == null)
        {
            yield break; // Error already handled
        }

        // Step 2: Poll job status until complete
        yield return PollJobStatus(statusUrl, onProgress, onSuccess, onError);
    }

    /// <summary>
    /// Create music generation job
    /// </summary>
    private IEnumerator CreateMusicJob(
        MusicRequest request,
        Action<string, string> onJobCreated,
        Action<string> onError)
    {
        string json = JsonUtility.ToJson(request);
        byte[] bodyRaw = Encoding.UTF8.GetBytes(json);

        using (UnityWebRequest www = new UnityWebRequest(
            $"{API_BASE_URL}/generate-music",
            "POST"))
        {
            www.uploadHandler = new UploadHandlerRaw(bodyRaw);
            www.downloadHandler = new DownloadHandlerBuffer();
            www.SetRequestHeader("Content-Type", "application/json");

            yield return www.SendWebRequest();

            if (www.result != UnityWebRequest.Result.Success)
            {
                HandleHttpError(www, onError);
                yield break;
            }

            try
            {
                var response = JsonUtility.FromJson<JobCreatedResponse>(www.downloadHandler.text);

                if (response.success)
                {
                    Debug.Log($"Music job created: {response.jobId} (estimated: {response.estimatedTime})");
                    onJobCreated?.Invoke(response.jobId, response.statusUrl);
                }
                else
                {
                    onError?.Invoke("Failed to create music job");
                }
            }
            catch (Exception ex)
            {
                onError?.Invoke($"Failed to parse job response: {ex.Message}");
            }
        }
    }

    /// <summary>
    /// Poll job status until completed or failed
    /// </summary>
    /// <param name="statusUrl">Relative URL path (e.g., "/api/generate-music/status/{jobId}")</param>
    private IEnumerator PollJobStatus(
        string statusUrl,
        Action<int> onProgress,
        Action<GenerationResult> onSuccess,
        Action<string> onError)
    {
        const int pollIntervalSeconds = 5; // Poll every 5 seconds
        const int maxAttempts = 60;        // Timeout after 5 minutes

        int attempts = 0;

        while (attempts < maxAttempts)
        {
            yield return new WaitForSeconds(pollIntervalSeconds);
            attempts++;

            using (UnityWebRequest www = UnityWebRequest.Get($"{API_BASE_URL}{statusUrl}"))
            {
                yield return www.SendWebRequest();

                if (www.result != UnityWebRequest.Result.Success)
                {
                    Debug.LogWarning($"Status poll failed: {www.error}");
                    continue; // Retry on next iteration
                }

                try
                {
                    var status = JsonUtility.FromJson<JobStatusResponse>(www.downloadHandler.text);

                    Debug.Log($"Job {status.jobId}: {status.status} ({status.progress}%)");
                    onProgress?.Invoke(status.progress);

                    if (status.status == "completed")
                    {
                        onSuccess?.Invoke(status.result);
                        yield break;
                    }
                    else if (status.status == "failed")
                    {
                        string errorMsg = status.error != null
                            ? status.error.message
                            : "Job failed";
                        onError?.Invoke(errorMsg);
                        yield break;
                    }
                    // Continue polling if status is "pending" or "processing"
                }
                catch (Exception ex)
                {
                    Debug.LogError($"Failed to parse status: {ex.Message}");
                }
            }
        }

        // Timeout
        onError?.Invoke("Job timed out after 5 minutes");
    }
}
```

### Usage Example: Generate Music with Progress Bar

```csharp
using UnityEngine;
using UnityEngine.UI;

public class MusicGeneratorExample : MonoBehaviour
{
    [SerializeField] private InputField promptInput;
    [SerializeField] private Dropdown moodDropdown;
    [SerializeField] private Slider durationSlider;
    [SerializeField] private Button generateButton;
    [SerializeField] private Slider progressBar;
    [SerializeField] private Text statusText;
    [SerializeField] private AudioSource audioSource;

    private AIMediaClient apiClient;

    void Start()
    {
        apiClient = gameObject.AddComponent<AIMediaClient>();
        generateButton.onClick.AddListener(OnGenerateMusicClicked);

        // Configure dropdown options
        moodDropdown.options = new List<Dropdown.OptionData> {
            new Dropdown.OptionData("Epic"),
            new Dropdown.OptionData("Calm"),
            new Dropdown.OptionData("Energetic"),
            new Dropdown.OptionData("Dark")
        };
    }

    void OnGenerateMusicClicked()
    {
        var request = new MusicRequest
        {
            prompt = promptInput.text,
            mood = moodDropdown.options[moodDropdown.value].text.ToLower(),
            style = "orchestral",
            duration = (int)durationSlider.value,
            model = "suno",
            instrumental = true
        };

        generateButton.interactable = false;
        progressBar.value = 0;
        statusText.text = "Creating music job...";

        StartCoroutine(apiClient.GenerateMusic(
            request,
            onProgress: (progress) => {
                progressBar.value = progress / 100f;
                statusText.text = $"Generating music... {progress}%";
            },
            onSuccess: (result) => {
                statusText.text = "Music ready! Downloading...";
                StartCoroutine(DownloadAndPlayMusic(result.url));
                generateButton.interactable = true;
            },
            onError: (error) => {
                statusText.text = $"Error: {error}";
                generateButton.interactable = true;
                Debug.LogError($"Music generation failed: {error}");
            }
        ));
    }

    IEnumerator DownloadAndPlayMusic(string url)
    {
        using (UnityWebRequest www = UnityWebRequestMultimedia.GetAudioClip(url, AudioType.MPEG))
        {
            yield return www.SendWebRequest();

            if (www.result == UnityWebRequest.Result.Success)
            {
                AudioClip clip = DownloadHandlerAudioClip.GetContent(www);
                audioSource.clip = clip;
                audioSource.Play();
                statusText.text = "Playing music!";
            }
            else
            {
                statusText.text = $"Failed to download music: {www.error}";
            }
        }
    }
}
```

---

## Video Generation (Async)

### Async Video Generation with Webhook Support

```csharp
using System.Collections;
using UnityEngine;
using UnityEngine.Networking;
using AIMediaGeneration;

public partial class AIMediaClient : MonoBehaviour
{
    /// <summary>
    /// Generate video asynchronously (120-300 seconds)
    /// Automatically polls job status until complete
    /// </summary>
    /// <param name="request">Video generation parameters</param>
    /// <param name="onProgress">Callback with progress percentage (0-100)</param>
    /// <param name="onSuccess">Callback with video URL and metadata</param>
    /// <param name="onError">Callback with error message</param>
    public IEnumerator GenerateVideo(
        VideoRequest request,
        Action<int> onProgress,
        Action<GenerationResult> onSuccess,
        Action<string> onError)
    {
        // Step 1: Create video generation job
        string jobId = null;
        string statusUrl = null;

        yield return CreateVideoJob(request,
            (id, url) => {
                jobId = id;
                statusUrl = url;
            },
            onError);

        if (jobId == null)
        {
            yield break; // Error already handled
        }

        // Step 2: Poll job status until complete
        // Note: Polling interval is longer for video (10 seconds)
        yield return PollJobStatusLong(statusUrl, onProgress, onSuccess, onError);
    }

    /// <summary>
    /// Create video generation job
    /// </summary>
    private IEnumerator CreateVideoJob(
        VideoRequest request,
        Action<string, string> onJobCreated,
        Action<string> onError)
    {
        string json = JsonUtility.ToJson(request);
        byte[] bodyRaw = Encoding.UTF8.GetBytes(json);

        using (UnityWebRequest www = new UnityWebRequest(
            $"{API_BASE_URL}/generate-video",
            "POST"))
        {
            www.uploadHandler = new UploadHandlerRaw(bodyRaw);
            www.downloadHandler = new DownloadHandlerBuffer();
            www.SetRequestHeader("Content-Type", "application/json");

            yield return www.SendWebRequest();

            if (www.result != UnityWebRequest.Result.Success)
            {
                HandleHttpError(www, onError);
                yield break;
            }

            try
            {
                var response = JsonUtility.FromJson<JobCreatedResponse>(www.downloadHandler.text);

                if (response.success)
                {
                    Debug.Log($"Video job created: {response.jobId} (estimated: {response.estimatedTime})");
                    onJobCreated?.Invoke(response.jobId, response.statusUrl);
                }
                else
                {
                    onError?.Invoke("Failed to create video job");
                }
            }
            catch (Exception ex)
            {
                onError?.Invoke($"Failed to parse job response: {ex.Message}");
            }
        }
    }

    /// <summary>
    /// Poll job status with longer intervals for video generation
    /// </summary>
    private IEnumerator PollJobStatusLong(
        string statusUrl,
        Action<int> onProgress,
        Action<GenerationResult> onSuccess,
        Action<string> onError)
    {
        const int pollIntervalSeconds = 10; // Poll every 10 seconds (longer than music)
        const int maxAttempts = 120;        // Timeout after 20 minutes

        int attempts = 0;

        while (attempts < maxAttempts)
        {
            yield return new WaitForSeconds(pollIntervalSeconds);
            attempts++;

            using (UnityWebRequest www = UnityWebRequest.Get($"{API_BASE_URL}{statusUrl}"))
            {
                yield return www.SendWebRequest();

                if (www.result != UnityWebRequest.Result.Success)
                {
                    Debug.LogWarning($"Status poll failed: {www.error}");
                    continue; // Retry on next iteration
                }

                try
                {
                    var status = JsonUtility.FromJson<JobStatusResponse>(www.downloadHandler.text);

                    Debug.Log($"Job {status.jobId}: {status.status} ({status.progress}%)");
                    onProgress?.Invoke(status.progress);

                    if (status.status == "completed")
                    {
                        onSuccess?.Invoke(status.result);
                        yield break;
                    }
                    else if (status.status == "failed")
                    {
                        string errorMsg = status.error != null
                            ? status.error.message
                            : "Job failed";
                        onError?.Invoke(errorMsg);
                        yield break;
                    }
                }
                catch (Exception ex)
                {
                    Debug.LogError($"Failed to parse status: {ex.Message}");
                }
            }
        }

        // Timeout
        onError?.Invoke("Job timed out after 20 minutes");
    }
}
```

### Usage Example: Generate and Play Video

```csharp
using UnityEngine;
using UnityEngine.UI;
using UnityEngine.Video;

public class VideoGeneratorExample : MonoBehaviour
{
    [SerializeField] private InputField promptInput;
    [SerializeField] private Slider durationSlider;
    [SerializeField] private Button generateButton;
    [SerializeField] private Slider progressBar;
    [SerializeField] private Text statusText;
    [SerializeField] private VideoPlayer videoPlayer;
    [SerializeField] private RawImage videoDisplay;

    private AIMediaClient apiClient;

    void Start()
    {
        apiClient = gameObject.AddComponent<AIMediaClient>();
        generateButton.onClick.AddListener(OnGenerateVideoClicked);

        // Configure video player
        videoPlayer.playOnAwake = false;
        videoPlayer.targetTexture = null; // Render to RawImage
    }

    void OnGenerateVideoClicked()
    {
        var request = new VideoRequest
        {
            prompt = promptInput.text,
            duration = (int)durationSlider.value
        };

        generateButton.interactable = false;
        progressBar.value = 0;
        statusText.text = "Creating video job...";

        StartCoroutine(apiClient.GenerateVideo(
            request,
            onProgress: (progress) => {
                progressBar.value = progress / 100f;
                statusText.text = $"Generating video... {progress}%";
            },
            onSuccess: (result) => {
                statusText.text = "Video ready! Loading...";
                LoadAndPlayVideo(result.url);
                generateButton.interactable = true;
            },
            onError: (error) => {
                statusText.text = $"Error: {error}";
                generateButton.interactable = true;
                Debug.LogError($"Video generation failed: {error}");
            }
        ));
    }

    void LoadAndPlayVideo(string url)
    {
        videoPlayer.url = url;
        videoPlayer.Prepare();

        videoPlayer.prepareCompleted += (source) => {
            videoDisplay.gameObject.SetActive(true);
            videoPlayer.Play();
            statusText.text = "Playing video!";
        };
    }
}
```

---

## Health Check

### Check API Health Status

```csharp
using System.Collections;
using UnityEngine;
using UnityEngine.Networking;
using AIMediaGeneration;

public partial class AIMediaClient : MonoBehaviour
{
    /// <summary>
    /// Check health status of all API services
    /// </summary>
    /// <param name="onSuccess">Callback with health check results</param>
    /// <param name="onError">Callback with error message</param>
    public IEnumerator CheckHealth(
        Action<HealthCheckResponse> onSuccess,
        Action<string> onError)
    {
        using (UnityWebRequest www = UnityWebRequest.Get($"{API_BASE_URL}/health"))
        {
            yield return www.SendWebRequest();

            if (www.result != UnityWebRequest.Result.Success)
            {
                onError?.Invoke($"Health check failed: {www.error}");
                yield break;
            }

            try
            {
                var response = JsonUtility.FromJson<HealthCheckResponse>(www.downloadHandler.text);
                onSuccess?.Invoke(response);
            }
            catch (Exception ex)
            {
                onError?.Invoke($"Failed to parse health response: {ex.Message}");
            }
        }
    }
}
```

### Usage Example: Display Health Status

```csharp
using UnityEngine;
using UnityEngine.UI;

public class HealthCheckExample : MonoBehaviour
{
    [SerializeField] private Text statusText;
    [SerializeField] private Button checkButton;

    private AIMediaClient apiClient;

    void Start()
    {
        apiClient = gameObject.AddComponent<AIMediaClient>();
        checkButton.onClick.AddListener(OnCheckHealthClicked);
    }

    void OnCheckHealthClicked()
    {
        statusText.text = "Checking API health...";

        StartCoroutine(apiClient.CheckHealth(
            onSuccess: (health) => {
                string status = $"Overall Status: {health.status}\n\n";
                status += $"Gemini: {health.services.gemini.status}\n";
                status += $"AI Music: {health.services.aiMusic.status}\n";
                status += $"fal.ai: {health.services.falAi.status}\n";

                statusText.text = status;

                if (health.status != "healthy")
                {
                    Debug.LogWarning("API is degraded or unhealthy!");
                }
            },
            onError: (error) => {
                statusText.text = $"Health check failed: {error}";
                Debug.LogError(error);
            }
        ));
    }
}
```

---

## Error Handling

### Comprehensive Error Handling Pattern

```csharp
using UnityEngine;

public class RobustMediaGenerator : MonoBehaviour
{
    private AIMediaClient apiClient;
    private int retryCount = 0;
    private const int MAX_RETRIES = 3;

    void Start()
    {
        apiClient = gameObject.AddComponent<AIMediaClient>();
    }

    /// <summary>
    /// Generate image with automatic retry on failure
    /// </summary>
    public void GenerateImageWithRetry(string prompt)
    {
        StartCoroutine(apiClient.GenerateImage(
            prompt,
            onSuccess: (texture) => {
                Debug.Log("Image generated successfully!");
                retryCount = 0; // Reset retry count
                // Handle success...
            },
            onError: (error) => {
                Debug.LogError($"Image generation failed: {error}");

                // Parse error and decide whether to retry
                if (ShouldRetry(error) && retryCount < MAX_RETRIES)
                {
                    retryCount++;
                    Debug.Log($"Retrying... (attempt {retryCount}/{MAX_RETRIES})");

                    // Wait before retry (exponential backoff)
                    float delay = Mathf.Pow(2, retryCount); // 2, 4, 8 seconds
                    Invoke(nameof(RetryImageGeneration), delay);
                }
                else
                {
                    // Give up after max retries
                    ShowErrorToUser($"Failed after {MAX_RETRIES} attempts: {error}");
                    retryCount = 0;
                }
            }
        ));
    }

    /// <summary>
    /// Determine if error is retryable
    /// </summary>
    private bool ShouldRetry(string error)
    {
        // Retry on transient errors
        string[] retryableErrors = {
            "TIMEOUT",
            "SERVICE_UNAVAILABLE",
            "API_ERROR",
            "RATE_LIMIT_EXCEEDED"
        };

        foreach (var retryableError in retryableErrors)
        {
            if (error.Contains(retryableError))
            {
                return true;
            }
        }

        // Don't retry on client errors
        string[] nonRetryableErrors = {
            "INVALID_PROMPT",
            "INVALID_PARAMETERS",
            "CONTENT_POLICY_VIOLATION",
            "UNAUTHORIZED"
        };

        foreach (var nonRetryableError in nonRetryableErrors)
        {
            if (error.Contains(nonRetryableError))
            {
                return false;
            }
        }

        // Default: retry
        return true;
    }

    private void ShowErrorToUser(string message)
    {
        // Display error in UI
        Debug.LogError(message);
        // TODO: Show error dialog to user
    }

    private void RetryImageGeneration()
    {
        // Retry logic (reuse previous prompt)
        GenerateImageWithRetry("previous prompt");
    }
}
```

### Error Code Reference

| Error Code | HTTP Status | Description | Retryable? | Action |
|-----------|-------------|-------------|------------|--------|
| `INVALID_PROMPT` | 400 | Prompt is empty or invalid | No | Fix prompt and retry |
| `INVALID_PARAMETERS` | 400 | Request parameters invalid | No | Fix parameters and retry |
| `PROMPT_TOO_LONG` | 400 | Prompt exceeds 1000 chars | No | Shorten prompt and retry |
| `UNAUTHORIZED` | 401 | Invalid API key | No | Check API configuration |
| `CONTENT_POLICY_VIOLATION` | 422 | Content violates policies | No | Modify prompt to be appropriate |
| `RATE_LIMIT_EXCEEDED` | 429 | Too many requests | Yes | Wait `retryAfter` seconds and retry |
| `API_ERROR` | 502 | Third-party API error | Yes | Retry with exponential backoff |
| `SERVICE_UNAVAILABLE` | 503 | API service is down | Yes | Retry after delay |
| `TIMEOUT` | 504 | Request timed out | Yes | Retry with longer timeout |
| `INTERNAL_ERROR` | 500 | Unexpected server error | Yes | Retry once |
| `JOB_NOT_FOUND` | 404 | Job ID doesn't exist | No | Check job ID or create new job |
| `STORAGE_ERROR` | 500 | Failed to save job state | Yes | Retry once |

---

## Displaying Results

### Display Image on Sprite Renderer

```csharp
public void DisplayImageOnSprite(Texture2D texture)
{
    SpriteRenderer spriteRenderer = GetComponent<SpriteRenderer>();

    Sprite sprite = Sprite.Create(
        texture,
        new Rect(0, 0, texture.width, texture.height),
        new Vector2(0.5f, 0.5f), // Pivot at center
        100f // Pixels per unit
    );

    spriteRenderer.sprite = sprite;
}
```

### Display Image on UI RawImage

```csharp
public void DisplayImageOnUI(Texture2D texture, RawImage uiImage)
{
    uiImage.texture = texture;
    uiImage.gameObject.SetActive(true);

    // Optional: Adjust aspect ratio
    float aspect = (float)texture.width / texture.height;
    uiImage.GetComponent<AspectRatioFitter>().aspectRatio = aspect;
}
```

### Apply Image as Material Texture

```csharp
public void ApplyTextureToMaterial(Texture2D texture)
{
    MeshRenderer meshRenderer = GetComponent<MeshRenderer>();

    // Create new material instance
    Material material = new Material(meshRenderer.material);
    material.mainTexture = texture;
    meshRenderer.material = material;
}
```

### Play Audio from URL

```csharp
public IEnumerator PlayAudioFromUrl(string url, AudioSource audioSource)
{
    using (UnityWebRequest www = UnityWebRequestMultimedia.GetAudioClip(url, AudioType.MPEG))
    {
        yield return www.SendWebRequest();

        if (www.result == UnityWebRequest.Result.Success)
        {
            AudioClip clip = DownloadHandlerAudioClip.GetContent(www);
            audioSource.clip = clip;
            audioSource.Play();
        }
        else
        {
            Debug.LogError($"Failed to download audio: {www.error}");
        }
    }
}
```

### Play Video from URL

```csharp
public void PlayVideoFromUrl(string url, VideoPlayer videoPlayer, RawImage display)
{
    videoPlayer.url = url;
    videoPlayer.prepareCompleted += (source) => {
        display.texture = videoPlayer.texture;
        display.gameObject.SetActive(true);
        videoPlayer.Play();
    };
    videoPlayer.Prepare();
}
```

---

## Best Practices

### 1. API URL Configuration

Use a ScriptableObject or configuration file for the API URL:

```csharp
[CreateAssetMenu(fileName = "APIConfig", menuName = "AI Media/API Config")]
public class APIConfig : ScriptableObject
{
    public string apiBaseUrl = "https://your-site.netlify.app/api";
    public int requestTimeout = 30;
    public int maxRetries = 3;
}
```

### 2. Singleton Pattern for API Client

Use a singleton to avoid multiple API client instances:

```csharp
public class AIMediaClient : MonoBehaviour
{
    private static AIMediaClient _instance;

    public static AIMediaClient Instance
    {
        get
        {
            if (_instance == null)
            {
                GameObject obj = new GameObject("AIMediaClient");
                _instance = obj.AddComponent<AIMediaClient>();
                DontDestroyOnLoad(obj);
            }
            return _instance;
        }
    }
}
```

### 3. Cache Generated Media

Save generated textures/audio to avoid regenerating:

```csharp
private Dictionary<string, Texture2D> imageCache = new Dictionary<string, Texture2D>();

public void GenerateOrGetCachedImage(string prompt, Action<Texture2D> onReady)
{
    if (imageCache.ContainsKey(prompt))
    {
        onReady?.Invoke(imageCache[prompt]);
        return;
    }

    StartCoroutine(apiClient.GenerateImage(
        prompt,
        onSuccess: (texture) => {
            imageCache[prompt] = texture;
            onReady?.Invoke(texture);
        },
        onError: (error) => {
            Debug.LogError(error);
        }
    ));
}
```

### 4. Progress Feedback for Long Operations

Always show progress for async operations:

```csharp
public IEnumerator GenerateMusicWithFeedback(MusicRequest request)
{
    // Show loading spinner
    loadingSpinner.SetActive(true);

    yield return apiClient.GenerateMusic(
        request,
        onProgress: (progress) => {
            progressBar.value = progress / 100f;
            progressText.text = $"{progress}%";
        },
        onSuccess: (result) => {
            loadingSpinner.SetActive(false);
            // Handle success
        },
        onError: (error) => {
            loadingSpinner.SetActive(false);
            // Handle error
        }
    );
}
```

### 5. Cancel Long-Running Jobs

Implement job cancellation for better UX:

```csharp
private Coroutine currentJob;

public void CancelCurrentJob()
{
    if (currentJob != null)
    {
        StopCoroutine(currentJob);
        currentJob = null;
        Debug.Log("Job cancelled by user");
    }
}

public void StartMusicGeneration(MusicRequest request)
{
    currentJob = StartCoroutine(apiClient.GenerateMusic(
        request,
        onProgress: null,
        onSuccess: (result) => {
            currentJob = null;
            // Handle success
        },
        onError: (error) => {
            currentJob = null;
            // Handle error
        }
    ));
}
```

### 6. Memory Management

Dispose of textures and audio clips when no longer needed:

```csharp
void OnDestroy()
{
    // Clean up cached textures
    foreach (var texture in imageCache.Values)
    {
        Destroy(texture);
    }
    imageCache.Clear();
}
```

### 7. Thread Safety

UnityWebRequest must be called from the main thread. Use coroutines, not background threads.

```csharp
// CORRECT: Use coroutines
StartCoroutine(apiClient.GenerateImage(...));

// INCORRECT: Don't use Thread or Task
// Thread thread = new Thread(() => { apiClient.GenerateImage(...); }); // DON'T DO THIS
```

---

## Troubleshooting

### Common Issues and Solutions

#### Issue: "CORS Error" in Unity WebGL Build

**Solution**: CORS is automatically handled by Netlify Functions. If you still see CORS errors in WebGL:

1. Ensure you're calling the correct API URL (must include `/api` prefix)
2. Check that Netlify Function has CORS headers configured
3. Try running from a web server (not `file://` protocol)

#### Issue: "UnityWebRequest timeout"

**Solution**: Increase timeout for long-running operations:

```csharp
www.timeout = 60; // 60 seconds
```

#### Issue: "Texture not displaying"

**Solution**: Ensure texture is marked as readable:

```csharp
Texture2D texture = new Texture2D(2, 2);
texture.LoadImage(imageBytes); // Automatically marks as readable
```

#### Issue: "Audio not playing from URL"

**Solution**: Verify audio format is supported by Unity:

```csharp
// Use AudioType.MPEG for MP3
UnityWebRequestMultimedia.GetAudioClip(url, AudioType.MPEG);

// Use AudioType.WAV for WAV
UnityWebRequestMultimedia.GetAudioClip(url, AudioType.WAV);
```

#### Issue: "JSON parsing fails"

**Solution**: Unity's `JsonUtility` doesn't support all JSON features. For complex JSON, use Newtonsoft.Json:

```csharp
// Add Newtonsoft.Json via Package Manager
using Newtonsoft.Json;

var response = JsonConvert.DeserializeObject<ImageResponse>(json);
```

#### Issue: "Job status stuck at 'pending'"

**Solution**: This indicates the third-party API (AI Music API or fal.ai) is slow or down:

1. Check API health status: `GET /api/health`
2. Verify API keys are configured correctly in Netlify dashboard
3. Wait longer (music: 60-120s, video: 120-300s)
4. Check Netlify Function logs for errors

#### Issue: "Rate limit exceeded"

**Solution**: Implement client-side rate limiting:

```csharp
private float lastRequestTime = 0f;
private const float MIN_REQUEST_INTERVAL = 6f; // 10 requests per minute

public void MakeRequest()
{
    if (Time.time - lastRequestTime < MIN_REQUEST_INTERVAL)
    {
        Debug.LogWarning("Rate limit: Please wait before making another request");
        return;
    }

    lastRequestTime = Time.time;
    // Make API request...
}
```

#### Issue: "Content policy violation"

**Solution**: The AI provider rejected your prompt as inappropriate:

1. Modify the prompt to be more appropriate
2. Avoid violent, sexual, or harmful content
3. Use family-friendly language
4. See provider's content policy documentation

---

## Additional Resources

- **API Documentation**: [README.md](../README.md)
- **Quickstart Guide**: [quickstart.md](../.specify/memory/002-ai-media-generation-api/quickstart.md)
- **Data Model**: [data-model.md](../.specify/memory/002-ai-media-generation-api/data-model.md)
- **Unity Documentation**: [UnityWebRequest](https://docs.unity3d.com/Manual/UnityWebRequest.html)

---

## Example Project Structure

```
Assets/
  Scripts/
    AIMediaGeneration/
      Core/
        AIMediaClient.cs          # Main API client
        AIMediaTypes.cs           # Data structures
        AIMediaConfig.cs          # Configuration ScriptableObject
      Examples/
        ImageGeneratorExample.cs  # Image generation demo
        MusicGeneratorExample.cs  # Music generation demo
        VideoGeneratorExample.cs  # Video generation demo
      Utilities/
        MediaCache.cs             # Cache manager
        ErrorHandler.cs           # Centralized error handling
  Scenes/
    AIMediaDemo.unity             # Demo scene
  Resources/
    APIConfig.asset               # API configuration
```

---

**Happy Generating!**

For issues or questions, see [GitHub Issues](https://github.com/YourOrg/MagicWordsAPI/issues).
