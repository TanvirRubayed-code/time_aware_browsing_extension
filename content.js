// Content script for Time-Aware Browsing Extension

let currentDomain = '';
let timerBar = null;
let lastActivityTime = Date.now();
let isInitialized = false;
let isDisabled = false;

// Initialize with delay to ensure DOM is ready
async function initialize() {
  if (isInitialized) return;
  
  try {
    currentDomain = window.location.hostname;
    if (!currentDomain || currentDomain === '') {
      console.log('No valid domain, skipping initialization');
      return;
    }
    
    // Skip for certain URLs
    if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') {
      return;
    }
    
    // Check if domain is disabled
    const disabled = await checkIfDisabled();
    if (disabled) {
      isDisabled = true;
      console.log('Extension disabled for this domain');
      return;
    }
    
    isInitialized = true;
    createTimerBar();
    updateTimerDisplay();
    setupActivityListeners();
    checkIfBlocked();
  } catch (e) {
    console.error('Time-Aware Browsing init error:', e);
  }
}

// Check if current domain is in disabled list
async function checkIfDisabled() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({
      action: 'checkIfDisabled',
      domain: currentDomain
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.log('Error checking disabled status:', chrome.runtime.lastError);
        resolve(false);
        return;
      }
      resolve(response && response.disabled);
    });
  });
}

// Wait for DOM to be ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initialize);
} else {
  initialize();
}

// Check if current domain is blocked
async function checkIfBlocked() {
  try {
    if (!chrome.runtime?.id) return;
    chrome.runtime.sendMessage({
      action: 'checkLimitBeforeLoad',
      domain: currentDomain
    }, (response) => {
      if (chrome.runtime.lastError) return;
      if (response && response.blocked) {
        showBlockedPage();
      }
    });
  } catch (e) {
    if (!e.message?.includes('Extension context invalidated')) {
      console.error('Error in checkIfBlocked:', e);
    }
  }
}

// Create timer bar at top of page
function createTimerBar() {
  if (timerBar || !document.documentElement) return;
  
  try {
    timerBar = document.createElement('div');
    timerBar.id = 'time-aware-timer-bar';
    timerBar.innerHTML = `
      <div class="timer-content">
        <span class="timer-text">00:00 / 00:30</span>
      </div>
    `;
    
    // Make it draggable
    makeTimerDraggable(timerBar);
    
    // Wait a bit for page to render
    setTimeout(() => {
      if (document.documentElement) {
        document.documentElement.appendChild(timerBar);
      }
    }, 100);
  } catch (e) {
    console.error('Error creating timer bar:', e);
  }
}

// Make timer draggable
function makeTimerDraggable(element) {
  let isDragging = false;
  let currentX;
  let currentY;
  let initialX;
  let initialY;
  let xOffset = 0;
  let yOffset = 0;

  element.addEventListener('mousedown', dragStart);
  document.addEventListener('mousemove', drag);
  document.addEventListener('mouseup', dragEnd);

  function dragStart(e) {
    // Only drag if clicking on the timer itself, not other elements
    if (e.target === element || e.target.classList.contains('timer-content') || e.target.classList.contains('timer-text')) {
      initialX = e.clientX - xOffset;
      initialY = e.clientY - yOffset;
      isDragging = true;
      element.style.cursor = 'grabbing';
    }
  }

  function drag(e) {
    if (isDragging) {
      e.preventDefault();
      currentX = e.clientX - initialX;
      currentY = e.clientY - initialY;
      xOffset = currentX;
      yOffset = currentY;

      setTranslate(currentX, currentY, element);
    }
  }

  function dragEnd(e) {
    if (isDragging) {
      initialX = currentX;
      initialY = currentY;
      isDragging = false;
      element.style.cursor = 'grab';
    }
  }

  function setTranslate(xPos, yPos, el) {
    el.style.transform = `translate(${xPos}px, ${yPos}px)`;
  }
}

// Update timer display
function updateTimerDisplay() {
  try {
    if (!chrome.runtime?.id) return;
    chrome.runtime.sendMessage({
      action: 'getTimeData',
      domain: currentDomain
    }, (data) => {
      if (chrome.runtime.lastError) return;
      
      if (!data || !timerBar) return;
      
      const hours = Math.floor(data.dailyUsage / 60);
      const minutes = data.dailyUsage % 60;
      const timeStr = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
      
      const limitHours = Math.floor(data.timeLimit / 60);
      const limitMinutes = data.timeLimit % 60;
      const limitStr = `${String(limitHours).padStart(2, '0')}:${String(limitMinutes).padStart(2, '0')}`;
      
      const timerText = timerBar.querySelector('.timer-text');
      if (timerText) {
        timerText.textContent = `${timeStr} / ${limitStr}`;
        timerBar.title = `Time on ${currentDomain}`;
        
        const remaining = data.timeLimit - data.dailyUsage;
        if (remaining <= 10 && remaining > 0) {
          timerBar.classList.add('warning');
          timerBar.classList.remove('exceeded');
        } else if (remaining <= 0) {
          timerBar.classList.add('exceeded');
          timerBar.classList.remove('warning');
        } else {
          timerBar.classList.remove('warning', 'exceeded');
        }
      }
    });
  } catch (e) {
    if (!e.message?.includes('Extension context invalidated')) {
      console.error('Error updating timer display:', e);
    }
  }
}

// Setup activity listeners
function setupActivityListeners() {
  let activityThrottled = false;
  let contextInvalidated = false;
  
  const reportActivity = () => {
    // If context was already invalidated, do nothing
    if (contextInvalidated || isDisabled) return;
    
    if (!activityThrottled) {
      try {
        // Check if extension context is still valid before sending
        if (!chrome.runtime?.id) {
          contextInvalidated = true;
          removeListeners();
          return;
        }

        chrome.runtime.sendMessage({
          action: 'activity',
          domain: currentDomain
        }, () => {
          if (chrome.runtime.lastError) {
            const msg = chrome.runtime.lastError.message || '';
            // If context is gone, stop all listeners permanently
            if (msg.includes('Extension context invalidated') ||
                msg.includes('Could not establish connection')) {
              contextInvalidated = true;
              removeListeners();
            }
          }
        });

        activityThrottled = true;
        setTimeout(() => { activityThrottled = false; }, 5000);
      } catch (e) {
        // Catch the synchronous "Extension context invalidated" throw
        if (e.message?.includes('Extension context invalidated')) {
          contextInvalidated = true;
          removeListeners();
        }
        // All other errors are silently ignored — no console spam
      }
    }
    lastActivityTime = Date.now();
  };
  
  const options = { passive: true };
  document.addEventListener('mousemove', reportActivity, options);
  document.addEventListener('mousedown', reportActivity, options);
  document.addEventListener('keydown', reportActivity, options);
  document.addEventListener('scroll', reportActivity, options);
  document.addEventListener('click', reportActivity, options);

  // Cleanly remove all listeners when context dies
  function removeListeners() {
    document.removeEventListener('mousemove', reportActivity, options);
    document.removeEventListener('mousedown', reportActivity, options);
    document.removeEventListener('keydown', reportActivity, options);
    document.removeEventListener('scroll', reportActivity, options);
    document.removeEventListener('click', reportActivity, options);
  }
}

// Listen for messages from background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  try {
    if (request.action === 'updateTimer') {
      if (!isDisabled) {
        updateTimerDisplay();
      }
    } else if (request.action === 'showWarning') {
      if (!isDisabled) {
        showWarningToast(request.domain, request.timeUsed);
      }
    } else if (request.action === 'showLimitExceeded') {
      if (!isDisabled) {
        showLimitExceededPopup(request.domain);
      }
    } else if (request.action === 'showBlockedPage') {
      if (!isDisabled) {
        showBlockedPage();
      }
    } else if (request.action === 'disableTracking') {
      isDisabled = true;
      isInitialized = false;
      if (timerBar) {
        timerBar.remove();
        timerBar = null;
      }
    } else if (request.action === 'enableTracking') {
      isDisabled = false;
      isInitialized = true; // skip the checkIfDisabled call inside initialize()
      // Directly create timer and set up listeners without re-checking storage
      createTimerBar();
      setTimeout(() => {
        updateTimerDisplay();
      }, 200);
      setupActivityListeners();
    }
  } catch (e) {
    console.error('Error handling message:', e);
  }
});

// Show warning toast (10 minutes remaining)
function showWarningToast(domain, timeUsed) {
  try {
    const toast = document.createElement('div');
    toast.className = 'time-aware-toast warning-toast';
    toast.innerHTML = `
      <div class="toast-content">
        <strong>⚠️ 10 minutes remaining</strong>
        <p>You've used ${timeUsed} minutes on ${domain} today.</p>
      </div>
    `;
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
      toast.classList.add('show');
    }, 100);
    
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, 5000);
  } catch (e) {
    console.error('Error showing warning toast:', e);
  }
}

// Show limit exceeded popup
function showLimitExceededPopup(domain) {
  try {
    const overlay = document.createElement('div');
    overlay.className = 'time-aware-overlay';
    overlay.innerHTML = `
      <div class="time-aware-modal">
        <h2>⏰ Time Limit Reached</h2>
        <p>You've reached your daily time limit for <strong>${domain}</strong>.</p>
        <p>What would you like to do?</p>
        <div class="modal-buttons">
          <button class="btn-close" id="close-tabs-btn">Close All Tabs</button>
          <button class="btn-add-time" id="add-time-btn">Add More Time</button>
        </div>
        <div class="add-time-section" id="add-time-section" style="display: none;">
          <label for="time-input">Add minutes:</label>
          <input type="number" id="time-input" min="5" value="15" step="5">
          <button class="btn-primary" id="confirm-add-time">Confirm</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(overlay);
    
    // Event listeners
    document.getElementById('close-tabs-btn').addEventListener('click', () => {
      chrome.runtime.sendMessage({
        action: 'closeAllTabs',
        domain: domain
      });
      overlay.remove();
    });
    
    document.getElementById('add-time-btn').addEventListener('click', () => {
      document.getElementById('add-time-section').style.display = 'block';
    });
    
    document.getElementById('confirm-add-time').addEventListener('click', () => {
      const minutes = parseInt(document.getElementById('time-input').value) || 15;
      chrome.runtime.sendMessage({
        action: 'addTime',
        domain: domain,
        minutes: minutes
      });
      overlay.remove();
    });
  } catch (e) {
    console.error('Error showing limit exceeded popup:', e);
  }
}

// Show blocked page when trying to visit after limit exceeded
function showBlockedPage() {
  try {
    document.body.innerHTML = '';
    document.body.style.margin = '0';
    document.body.style.padding = '0';
    document.body.style.height = '100vh';
    document.body.style.overflow = 'hidden';
    
    const blockedOverlay = document.createElement('div');
    blockedOverlay.className = 'time-aware-blocked-page';
    blockedOverlay.innerHTML = `
      <div class="blocked-content">
        <div class="blocked-icon">🚫</div>
        <h1>Time Limit Exceeded</h1>
        <p>You've already used your daily time limit for <strong>${currentDomain}</strong>.</p>
        <p>Your limit will reset at midnight, or you can add more time now.</p>
        <div class="blocked-buttons">
          <button class="btn-back" id="go-back-btn">Go Back</button>
          <button class="btn-add-time" id="add-more-time-btn">Add More Time</button>
        </div>
        <div class="add-time-section" id="blocked-add-time-section" style="display: none;">
          <label for="blocked-time-input">Add minutes:</label>
          <input type="number" id="blocked-time-input" min="5" value="15" step="5">
          <button class="btn-primary" id="blocked-confirm-add-time">Confirm</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(blockedOverlay);
    
    // Event listeners
    document.getElementById('go-back-btn').addEventListener('click', () => {
      window.history.back();
    });
    
    document.getElementById('add-more-time-btn').addEventListener('click', () => {
      document.getElementById('blocked-add-time-section').style.display = 'block';
    });
    
    document.getElementById('blocked-confirm-add-time').addEventListener('click', () => {
      const minutes = parseInt(document.getElementById('blocked-time-input').value) || 15;
      chrome.runtime.sendMessage({
        action: 'addTime',
        domain: currentDomain,
        minutes: minutes
      }, () => {
        location.reload();
      });
    });
  } catch (e) {
    console.error('Error showing blocked page:', e);
  }
}

// Handle first visit after 30 minutes — add extra time for today only
function showSetLimitPopup(domain) {
  try {
    const overlay = document.createElement('div');
    overlay.className = 'time-aware-overlay';
    overlay.innerHTML = `
      <div class="time-aware-modal">
        <h2>⏱️ 30 Minutes Used</h2>
        <p>You've used your default 30 minutes on <strong>${domain}</strong> today.</p>
        <p>Add more time for today? (Resets to 30 min tomorrow.)</p>
        <div class="limit-input-section">
          <label for="limit-input">Total minutes for today:</label>
          <input type="number" id="limit-input" min="31" value="60" step="15">
          <button class="btn-primary" id="set-limit-btn">Add Time for Today</button>
        </div>
        <p class="help-text">Or close all tabs to stop browsing this site today.</p>
        <button class="btn-secondary" id="close-all-btn">Close All Tabs</button>
      </div>
    `;
    
    document.body.appendChild(overlay);
    
    document.getElementById('set-limit-btn').addEventListener('click', () => {
      const limit = parseInt(document.getElementById('limit-input').value) || 60;
      chrome.runtime.sendMessage({
        action: 'setCustomLimit',
        domain: domain,
        limit: limit
      });
      overlay.remove();
    });
    
    document.getElementById('close-all-btn').addEventListener('click', () => {
      chrome.runtime.sendMessage({
        action: 'closeAllTabs',
        domain: domain
      });
      overlay.remove();
    });
  } catch (e) {
    console.error('Error showing set limit popup:', e);
  }
}
