/**
 * AI Media Generation Testing UI - Client-side Application
 *
 * Features:
 * - Tab navigation between Image, Music, and Video generation
 * - API client for /api/generate-image endpoint
 * - Form submission handling with validation
 * - Loading state management with spinners and progress indicators
 * - Result display (base64 images, audio players, video players)
 * - Error handling and user feedback
 * - CORS-compliant fetch requests
 *
 * @version 1.0.0
 */

// ============================================================================
// Constants and Configuration
// ============================================================================

const API_BASE_URL = window.location.origin;
const ENDPOINTS = {
  IMAGE: '/api/generate-image',
  MUSIC: '/api/generate-music',
  MUSIC_STATUS: '/api/generate-music/status',
  VIDEO: '/api/generate-video',
  VIDEO_STATUS: '/api/generate-video/status',
  HEALTH: '/api/health'
};

const MUSIC_POLL_INTERVAL_MS = 5000; // 5 seconds for music polling
const VIDEO_POLL_INTERVAL_MS = 10000; // 10 seconds for video polling
const MAX_POLL_ATTEMPTS = 120; // Max polling attempts (adjusts based on interval)

// ============================================================================
// State Management
// ============================================================================

const state = {
  currentTab: 'image',
  activePollTimers: new Map(), // Track active polling timers
  jobResults: new Map() // Cache job results
};

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Show an element by removing the 'hidden' attribute
 */
function show(element) {
  if (element) {
    element.removeAttribute('hidden');
  }
}

/**
 * Hide an element by adding the 'hidden' attribute
 */
function hide(element) {
  if (element) {
    element.setAttribute('hidden', '');
  }
}

/**
 * Display an error message to the user
 */
function showError(containerId, message) {
  const errorContainer = document.getElementById(containerId);
  if (errorContainer) {
    errorContainer.textContent = message;
    show(errorContainer);

    // Auto-hide after 10 seconds
    setTimeout(() => {
      hide(errorContainer);
    }, 10000);
  }
}

/**
 * Clear error message
 */
function clearError(containerId) {
  const errorContainer = document.getElementById(containerId);
  if (errorContainer) {
    errorContainer.textContent = '';
    hide(errorContainer);
  }
}

/**
 * Set loading state for a button
 */
function setButtonLoading(button, isLoading) {
  if (!button) return;

  const btnText = button.querySelector('.btn-text');
  const spinner = button.querySelector('.spinner');

  if (isLoading) {
    button.disabled = true;
    if (btnText) btnText.style.visibility = 'hidden';
    if (spinner) show(spinner);
  } else {
    button.disabled = false;
    if (btnText) btnText.style.visibility = 'visible';
    if (spinner) hide(spinner);
  }
}

/**
 * Show loading container
 */
function showLoading(loadingId) {
  const loading = document.getElementById(loadingId);
  if (loading) {
    show(loading);
  }
}

/**
 * Hide loading container
 */
function hideLoading(loadingId) {
  const loading = document.getElementById(loadingId);
  if (loading) {
    hide(loading);
  }
}

/**
 * Update progress bar
 */
function updateProgress(progressId, percentage) {
  const progress = document.getElementById(progressId);
  if (progress) {
    progress.style.width = `${percentage}%`;
  }
}

/**
 * Format error message from API response
 */
function formatErrorMessage(error, defaultMessage) {
  if (typeof error === 'string') {
    return error;
  }

  if (error.message) {
    return error.message;
  }

  if (error.error) {
    return typeof error.error === 'string' ? error.error : error.error.message || defaultMessage;
  }

  return defaultMessage;
}

/**
 * Download file from data URL
 */
function downloadFile(dataUrl, filename) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// ============================================================================
// API Client
// ============================================================================

/**
 * Make a fetch request to the API with proper error handling
 */
async function apiRequest(endpoint, options = {}) {
  const defaultOptions = {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    },
    ...options
  };

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, defaultOptions);

    // Try to parse JSON response
    let data;
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      data = await response.json();
    } else {
      data = { message: await response.text() };
    }

    // Handle non-2xx responses
    if (!response.ok) {
      throw {
        status: response.status,
        message: data.message || data.error || `Request failed with status ${response.status}`,
        data
      };
    }

    return data;
  } catch (error) {
    // Network error or parsing error
    if (error.status) {
      throw error; // Re-throw API errors
    }

    throw {
      status: 0,
      message: 'Network error: Unable to connect to the API',
      data: { error: error.message }
    };
  }
}

/**
 * Generate an image using the /api/generate-image endpoint
 */
async function generateImage(prompt) {
  return apiRequest(ENDPOINTS.IMAGE, {
    method: 'POST',
    body: JSON.stringify({ prompt })
  });
}

/**
 * Generate music using the /api/generate-music endpoint
 */
async function generateMusic(params) {
  return apiRequest(ENDPOINTS.MUSIC, {
    method: 'POST',
    body: JSON.stringify(params)
  });
}

/**
 * Get music generation status
 */
async function getMusicStatus(jobId) {
  return apiRequest(`${ENDPOINTS.MUSIC_STATUS}/${jobId}`, {
    method: 'GET'
  });
}

/**
 * Generate video using the /api/generate-video endpoint
 */
async function generateVideo(params) {
  return apiRequest(ENDPOINTS.VIDEO, {
    method: 'POST',
    body: JSON.stringify(params)
  });
}

/**
 * Get video generation status
 */
async function getVideoStatus(jobId) {
  return apiRequest(`${ENDPOINTS.VIDEO_STATUS}/${jobId}`, {
    method: 'GET'
  });
}

// ============================================================================
// Tab Navigation
// ============================================================================

/**
 * Switch to a different tab
 */
function switchTab(tabName) {
  // Update state
  state.currentTab = tabName;

  // Update tab buttons
  document.querySelectorAll('.tab-button').forEach(button => {
    const isActive = button.dataset.tab === tabName;
    button.classList.toggle('active', isActive);
    button.setAttribute('aria-selected', isActive);
  });

  // Update tab panels
  document.querySelectorAll('.tab-panel').forEach(panel => {
    const panelId = panel.id.replace('panel-', '');
    const isActive = panelId === tabName;

    if (isActive) {
      panel.classList.add('active');
      panel.removeAttribute('hidden');
    } else {
      panel.classList.remove('active');
      panel.setAttribute('hidden', '');
    }
  });
}

/**
 * Initialize tab navigation
 */
function initTabNavigation() {
  document.querySelectorAll('.tab-button').forEach(button => {
    button.addEventListener('click', (e) => {
      e.preventDefault();
      const tabName = button.dataset.tab;
      switchTab(tabName);
    });
  });
}

// ============================================================================
// Image Generation Handler
// ============================================================================

/**
 * Handle image generation form submission
 */
async function handleImageSubmit(event) {
  event.preventDefault();

  const form = event.target;
  const submitButton = form.querySelector('button[type="submit"]');
  const promptInput = form.querySelector('#image-prompt');
  const prompt = promptInput.value.trim();

  // Clear previous results and errors
  clearError('image-error');
  hide(document.getElementById('image-result'));

  // Validate input
  if (!prompt) {
    showError('image-error', 'Please enter a prompt');
    return;
  }

  try {
    // Show loading state
    setButtonLoading(submitButton, true);
    showLoading('image-loading');

    // Call API
    const response = await generateImage(prompt);

    // Display result
    if (response.success && response.image) {
      displayImageResult(response.image, prompt);
    } else {
      throw new Error('Invalid response format from server');
    }

  } catch (error) {
    console.error('Image generation error:', error);
    const errorMessage = formatErrorMessage(
      error.data || error,
      'Failed to generate image. Please try again.'
    );
    showError('image-error', errorMessage);
  } finally {
    // Reset loading state
    setButtonLoading(submitButton, false);
    hideLoading('image-loading');
  }
}

/**
 * Display generated image result
 */
function displayImageResult(imageDataUrl, prompt) {
  const resultContainer = document.getElementById('image-result');
  const imageDisplay = document.getElementById('image-display');
  const downloadButton = document.getElementById('image-download');

  if (!resultContainer || !imageDisplay) {
    console.error('Image result elements not found');
    return;
  }

  // Set image source (imageDataUrl already includes the data:image/png;base64, prefix)
  imageDisplay.src = imageDataUrl;
  imageDisplay.alt = prompt;

  // Setup download button
  if (downloadButton) {
    downloadButton.onclick = () => {
      const filename = `ai-image-${Date.now()}.png`;
      downloadFile(imageDataUrl, filename);
    };
  }

  // Show result
  show(resultContainer);
}

// ============================================================================
// Music Generation Handler (Placeholder for Phase 6)
// ============================================================================

/**
 * Handle music generation form submission
 */
async function handleMusicSubmit(event) {
  event.preventDefault();

  const form = event.target;
  const submitButton = form.querySelector('button[type="submit"]');

  // Clear previous results and errors
  clearError('music-error');
  hide(document.getElementById('music-result'));

  try {
    // Show loading state
    setButtonLoading(submitButton, true);
    showLoading('music-loading');

    // Extract form data
    const formData = new FormData(form);
    const params = {
      mood: formData.get('mood') || undefined,
      style: formData.get('style') || undefined,
      duration: parseInt(formData.get('duration')),
      model: formData.get('model'),
      lyrics: formData.get('lyrics') || undefined,
      instrumental: formData.has('instrumental')
    };

    // Remove undefined values
    Object.keys(params).forEach(key => {
      if (params[key] === undefined) delete params[key];
    });

    // Call API
    const response = await generateMusic(params);

    // Start polling for job status
    if (response.success && response.data && response.data.jobId) {
      await pollMusicStatus(response.data.jobId);
    } else {
      throw new Error('Invalid response format from server');
    }

  } catch (error) {
    console.error('Music generation error:', error);
    const errorMessage = formatErrorMessage(
      error.data || error,
      'Failed to generate music. Please try again.'
    );
    showError('music-error', errorMessage);
    hideLoading('music-loading');
    setButtonLoading(submitButton, false);
  }
}

/**
 * Poll music generation status
 */
async function pollMusicStatus(jobId, attempt = 0) {
  try {
    const response = await getMusicStatus(jobId);

    if (!response.success) {
      throw new Error('Failed to get job status');
    }

    const { status, result, error } = response.data;

    // Update progress
    const progress = Math.min((attempt / MAX_POLL_ATTEMPTS) * 100, 95);
    updateProgress('music-progress', progress);

    if (status === 'completed' && result) {
      // Success
      displayMusicResult(result, jobId);
      hideLoading('music-loading');
      const form = document.getElementById('form-music');
      const submitButton = form.querySelector('button[type="submit"]');
      setButtonLoading(submitButton, false);
      updateProgress('music-progress', 100);
    } else if (status === 'failed' || status === 'error') {
      // Failed
      throw new Error(error || 'Music generation failed');
    } else if (attempt >= MAX_POLL_ATTEMPTS) {
      // Timeout
      throw new Error('Music generation timed out. Please try again.');
    } else {
      // Still processing - poll again
      setTimeout(() => {
        pollMusicStatus(jobId, attempt + 1);
      }, MUSIC_POLL_INTERVAL_MS);
    }

  } catch (error) {
    console.error('Music status polling error:', error);
    const errorMessage = formatErrorMessage(
      error.data || error,
      'Failed to get music generation status.'
    );
    showError('music-error', errorMessage);
    hideLoading('music-loading');
    const form = document.getElementById('form-music');
    const submitButton = form.querySelector('button[type="submit"]');
    setButtonLoading(submitButton, false);
  }
}

/**
 * Display generated music result
 */
function displayMusicResult(result, jobId) {
  const resultContainer = document.getElementById('music-result');
  const audioPlayer = document.getElementById('audio-player');
  const audioSource = document.getElementById('audio-source');
  const jobIdDisplay = document.getElementById('music-job-id');
  const downloadButton = document.getElementById('music-download');

  if (!resultContainer || !audioPlayer || !audioSource) {
    console.error('Music result elements not found');
    return;
  }

  // Set audio source
  audioSource.src = result.audioUrl;
  audioPlayer.load();

  // Display job ID
  if (jobIdDisplay) {
    jobIdDisplay.textContent = jobId;
  }

  // Setup download button
  if (downloadButton && result.audioUrl) {
    downloadButton.onclick = () => {
      window.open(result.audioUrl, '_blank');
    };
  }

  // Show result
  show(resultContainer);
}

// ============================================================================
// Video Generation Handler (Placeholder for Phase 7)
// ============================================================================

/**
 * Handle video generation form submission
 */
async function handleVideoSubmit(event) {
  event.preventDefault();

  const form = event.target;
  const submitButton = form.querySelector('button[type="submit"]');

  // Clear previous results and errors
  clearError('video-error');
  hide(document.getElementById('video-result'));

  try {
    // Show loading state
    setButtonLoading(submitButton, true);
    showLoading('video-loading');

    // Extract form data
    const formData = new FormData(form);
    const params = {
      prompt: formData.get('prompt'),
      duration: parseInt(formData.get('duration')),
      webhookUrl: formData.get('webhookUrl') || undefined
    };

    // Remove undefined values
    Object.keys(params).forEach(key => {
      if (params[key] === undefined) delete params[key];
    });

    // Validate required fields
    if (!params.prompt) {
      throw new Error('Prompt is required');
    }

    // Call API
    const response = await generateVideo(params);

    // Start polling for job status
    if (response.success && response.data && response.data.jobId) {
      await pollVideoStatus(response.data.jobId);
    } else {
      throw new Error('Invalid response format from server');
    }

  } catch (error) {
    console.error('Video generation error:', error);
    const errorMessage = formatErrorMessage(
      error.data || error,
      'Failed to generate video. Please try again.'
    );
    showError('video-error', errorMessage);
    hideLoading('video-loading');
    setButtonLoading(submitButton, false);
  }
}

/**
 * Poll video generation status
 */
async function pollVideoStatus(jobId, attempt = 0) {
  try {
    const response = await getVideoStatus(jobId);

    if (!response.success) {
      throw new Error('Failed to get job status');
    }

    const { status, result, error } = response.data;

    // Update progress
    const progress = Math.min((attempt / MAX_POLL_ATTEMPTS) * 100, 95);
    updateProgress('video-progress', progress);

    if (status === 'completed' && result) {
      // Success
      displayVideoResult(result, jobId);
      hideLoading('video-loading');
      const form = document.getElementById('form-video');
      const submitButton = form.querySelector('button[type="submit"]');
      setButtonLoading(submitButton, false);
      updateProgress('video-progress', 100);
    } else if (status === 'failed' || status === 'error') {
      // Failed
      throw new Error(error || 'Video generation failed');
    } else if (attempt >= MAX_POLL_ATTEMPTS) {
      // Timeout
      throw new Error('Video generation timed out. Please try again.');
    } else {
      // Still processing - poll again
      setTimeout(() => {
        pollVideoStatus(jobId, attempt + 1);
      }, VIDEO_POLL_INTERVAL_MS);
    }

  } catch (error) {
    console.error('Video status polling error:', error);
    const errorMessage = formatErrorMessage(
      error.data || error,
      'Failed to get video generation status.'
    );
    showError('video-error', errorMessage);
    hideLoading('video-loading');
    const form = document.getElementById('form-video');
    const submitButton = form.querySelector('button[type="submit"]');
    setButtonLoading(submitButton, false);
  }
}

/**
 * Display generated video result
 */
function displayVideoResult(result, jobId) {
  const resultContainer = document.getElementById('video-result');
  const videoPlayer = document.getElementById('video-player');
  const videoSource = document.getElementById('video-source');
  const jobIdDisplay = document.getElementById('video-job-id');
  const downloadButton = document.getElementById('video-download');

  if (!resultContainer || !videoPlayer || !videoSource) {
    console.error('Video result elements not found');
    return;
  }

  // Set video source
  videoSource.src = result.videoUrl;
  videoPlayer.load();

  // Display job ID
  if (jobIdDisplay) {
    jobIdDisplay.textContent = jobId;
  }

  // Setup download button
  if (downloadButton && result.videoUrl) {
    downloadButton.onclick = () => {
      window.open(result.videoUrl, '_blank');
    };
  }

  // Show result
  show(resultContainer);
}

// ============================================================================
// Form Initialization
// ============================================================================

/**
 * Initialize all form handlers
 */
function initForms() {
  // Image generation form
  const imageForm = document.getElementById('form-image');
  if (imageForm) {
    imageForm.addEventListener('submit', handleImageSubmit);
  }

  // Music generation form
  const musicForm = document.getElementById('form-music');
  if (musicForm) {
    musicForm.addEventListener('submit', handleMusicSubmit);
  }

  // Video generation form
  const videoForm = document.getElementById('form-video');
  if (videoForm) {
    videoForm.addEventListener('submit', handleVideoSubmit);
  }
}

// ============================================================================
// Keyboard Navigation
// ============================================================================

/**
 * Handle keyboard navigation for tabs
 */
function initKeyboardNavigation() {
  document.addEventListener('keydown', (e) => {
    // Tab navigation with arrow keys
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const tabs = Array.from(document.querySelectorAll('.tab-button'));
      const currentIndex = tabs.findIndex(tab => tab.classList.contains('active'));

      if (currentIndex === -1) return;

      let newIndex;
      if (e.key === 'ArrowLeft') {
        newIndex = currentIndex > 0 ? currentIndex - 1 : tabs.length - 1;
      } else {
        newIndex = currentIndex < tabs.length - 1 ? currentIndex + 1 : 0;
      }

      tabs[newIndex].click();
      tabs[newIndex].focus();
    }
  });
}

// ============================================================================
// Application Initialization
// ============================================================================

/**
 * Initialize the application when DOM is ready
 */
function init() {
  console.log('AI Media Generation Testing UI - Initializing...');

  // Initialize tab navigation
  initTabNavigation();

  // Initialize form handlers
  initForms();

  // Initialize keyboard navigation
  initKeyboardNavigation();

  // Set initial tab
  switchTab(state.currentTab);

  console.log('Application initialized successfully');
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
