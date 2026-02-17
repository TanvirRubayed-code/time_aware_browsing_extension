// Background service worker for Time-Aware Browsing Extension

let activityDetected = {};
let currentActiveTab = null;

// Initialize extension
chrome.runtime.onInstalled.addListener(async () => {
  try {
    console.log('Time-Aware Browsing extension installed');
    
    // Clear any existing alarms
    await chrome.alarms.clearAll();
    
    // Set up midnight reset alarm
    chrome.alarms.create('midnightReset', {
      when: getNextMidnight(),
      periodInMinutes: 24 * 60
    });
    
    // Set up minute tracker
    chrome.alarms.create('minuteTracker', {
      periodInMinutes: 1
    });
    
    console.log('Alarms created successfully');
  } catch (error) {
    console.error('Error during installation:', error);
  }
});

// Get next midnight timestamp
function getNextMidnight() {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);
  return tomorrow.getTime();
}

// Handle alarms
chrome.alarms.onAlarm.addListener(async (alarm) => {
  try {
    if (alarm.name === 'midnightReset') {
      await resetDailyTimers();
    } else if (alarm.name === 'minuteTracker') {
      await updateTimers();
    }
  } catch (error) {
    console.error('Error in alarm handler:', error);
  }
});

// Reset all timers at midnight
async function resetDailyTimers() {
  try {
    const data = await chrome.storage.local.get(['domainData']);
    const domainData = data.domainData || {};
    
    // Reset daily usage AND time limit back to default for all domains
    for (let domain in domainData) {
      domainData[domain].dailyUsage = 0;
      domainData[domain].timeLimit = 30; // always back to default 30 min
      domainData[domain].limitExceeded = false;
      domainData[domain].warningShown = false;
    }
    
    await chrome.storage.local.set({ domainData });
    
    // Notify all tabs to update their displays
    const tabs = await chrome.tabs.query({});
    for (let tab of tabs) {
      try {
        await chrome.tabs.sendMessage(tab.id, { action: 'updateTimer' });
      } catch (e) {
        // Tab might not have content script loaded
      }
    }
  } catch (error) {
    console.error('Error resetting daily timers:', error);
  }
}

// Update timers every minute
async function updateTimers() {
  try {
    if (!currentActiveTab) return;
    
    const tab = await chrome.tabs.get(currentActiveTab).catch(() => null);
    if (!tab || !tab.url) return;
    
    // Skip chrome:// and other internal URLs
    if (!tab.url.startsWith('http')) return;
    
    const domain = new URL(tab.url).hostname;
    if (!domain || domain === '') return;
    
    // Check if domain is disabled
    const data = await chrome.storage.local.get(['disabledDomains']);
    const disabledDomains = data.disabledDomains || [];
    if (disabledDomains.includes(domain)) {
      return; // Skip tracking for disabled domains
    }
    
    // Check if there was activity in this domain
    if (activityDetected[domain]) {
      await incrementDomainTime(domain);
      activityDetected[domain] = false;
      
      // Send update to content script
      try {
        await chrome.tabs.sendMessage(tab.id, { action: 'updateTimer' });
      } catch (e) {
        console.log('Could not send message to tab:', e);
      }
    }
  } catch (error) {
    console.error('Error updating timers:', error);
  }
}

// Increment domain time by 1 minute
async function incrementDomainTime(domain) {
  try {
    const data = await chrome.storage.local.get(['domainData']);
    const domainData = data.domainData || {};
    
    if (!domainData[domain]) {
      domainData[domain] = {
        dailyUsage: 0,
        timeLimit: 30, // 30 minutes default — resets every midnight
        limitExceeded: false,
        warningShown: false
      };
    }
    
    domainData[domain].dailyUsage += 1; // Add 1 minute
    
    const timeLimit = domainData[domain].timeLimit;
    const dailyUsage = domainData[domain].dailyUsage;
    
    // Check for 10-minute warning
    if (timeLimit - dailyUsage === 10 && !domainData[domain].warningShown) {
      domainData[domain].warningShown = true;
      await showWarningNotification(domain, dailyUsage);
    }
    
    // Check if limit exceeded
    if (dailyUsage >= timeLimit && !domainData[domain].limitExceeded) {
      domainData[domain].limitExceeded = true;
      await handleLimitExceeded(domain);
    }
    
    await chrome.storage.local.set({ domainData });
  } catch (error) {
    console.error('Error incrementing domain time:', error);
  }
}

// Show 10-minute warning notification
async function showWarningNotification(domain, timeUsed) {
  try {
    const tabs = await chrome.tabs.query({ url: `*://${domain}/*` });
    for (let tab of tabs) {
      try {
        await chrome.tabs.sendMessage(tab.id, {
          action: 'showWarning',
          domain: domain,
          timeUsed: timeUsed
        });
      } catch (e) {
        console.log('Could not send warning to tab:', e);
      }
    }
  } catch (error) {
    console.error('Error showing warning:', error);
  }
}

// Handle when time limit is exceeded
async function handleLimitExceeded(domain) {
  try {
    const tabs = await chrome.tabs.query({ url: `*://${domain}/*` });
    
    if (tabs.length > 0) {
      // Show limit exceeded popup on the first tab
      try {
        await chrome.tabs.sendMessage(tabs[0].id, {
          action: 'showLimitExceeded',
          domain: domain
        });
      } catch (e) {
        console.log('Could not show limit exceeded popup:', e);
      }
    }
  } catch (error) {
    console.error('Error handling limit exceeded:', error);
  }
}

// Listen for activity from content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  try {
    if (request.action === 'activity') {
      const domain = request.domain;
      activityDetected[domain] = true;
      sendResponse({ received: true });
      
    } else if (request.action === 'checkIfDisabled') {
      chrome.storage.local.get(['disabledDomains'], (data) => {
        const disabledDomains = data.disabledDomains || [];
        const domain = request.domain;
        sendResponse({ disabled: disabledDomains.includes(domain) });
      });
      return true;
      
    } else if (request.action === 'getTimeData') {
      chrome.storage.local.get(['domainData'], (data) => {
        const domainData = data.domainData || {};
        const domain = request.domain;
        
        if (!domainData[domain]) {
          domainData[domain] = {
            dailyUsage: 0,
            timeLimit: 30,
            limitExceeded: false,
            warningShown: false
          };
        }
        
        sendResponse(domainData[domain]);
      });
      return true;
      
    } else if (request.action === 'closeAllTabs') {
      chrome.tabs.query({ url: `*://${request.domain}/*` }, (tabs) => {
        tabs.forEach(tab => chrome.tabs.remove(tab.id));
      });
      sendResponse({ success: true });
      
    } else if (request.action === 'addTime') {
      chrome.storage.local.get(['domainData'], async (data) => {
        const domainData = data.domainData || {};
        if (domainData[request.domain]) {
          domainData[request.domain].timeLimit += request.minutes;
          domainData[request.domain].limitExceeded = false;
          domainData[request.domain].warningShown = false;
          await chrome.storage.local.set({ domainData });
          
          // Update all tabs
          const tabs = await chrome.tabs.query({ url: `*://${request.domain}/*` });
          for (let tab of tabs) {
            try {
              await chrome.tabs.sendMessage(tab.id, { action: 'updateTimer' });
            } catch (e) {}
          }
          sendResponse({ success: true });
        }
      });
      return true;
      
    } else if (request.action === 'setCustomLimit') {
      // Treated exactly like addTime — extends today's limit only, not permanent
      chrome.storage.local.get(['domainData'], async (data) => {
        const domainData = data.domainData || {};
        if (!domainData[request.domain]) {
          domainData[request.domain] = {
            dailyUsage: 0,
            timeLimit: 30,
            limitExceeded: false,
            warningShown: false
          };
        }
        // Set the limit to whatever the user chose for today only
        domainData[request.domain].timeLimit = request.limit;
        domainData[request.domain].limitExceeded = false;
        domainData[request.domain].warningShown = false;
        await chrome.storage.local.set({ domainData });
        
        // Update all tabs
        const tabs = await chrome.tabs.query({ url: `*://${request.domain}/*` });
        for (let tab of tabs) {
          try {
            await chrome.tabs.sendMessage(tab.id, { action: 'updateTimer' });
          } catch (e) {}
        }
        sendResponse({ success: true });
      });
      return true;
      
    } else if (request.action === 'checkLimitBeforeLoad') {
      chrome.storage.local.get(['domainData'], (data) => {
        const domainData = data.domainData || {};
        const domain = request.domain;
        
        if (domainData[domain] && domainData[domain].limitExceeded) {
          sendResponse({ blocked: true });
        } else {
          sendResponse({ blocked: false });
        }
      });
      return true;
    }
  } catch (error) {
    console.error('Error in message listener:', error);
    sendResponse({ error: error.message });
  }
  
  return false;
});

// Track active tab
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  currentActiveTab = activeInfo.tabId;
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.active) {
    currentActiveTab = tabId;
  }
});

// Keep service worker alive
chrome.runtime.onStartup.addListener(() => {
  console.log('Extension started');
});

// Handle errors
self.addEventListener('error', (event) => {
  console.error('Service worker error:', event.error);
});

self.addEventListener('unhandledrejection', (event) => {
  console.error('Unhandled promise rejection:', event.reason);
});
