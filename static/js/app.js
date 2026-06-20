document.addEventListener('DOMContentLoaded', () => {
    // State variables
    let feedData = null;
    let activeTypeFilter = 'all';
    let searchQuery = '';
    
    // DOM Elements
    const btnRefresh = document.getElementById('btn-refresh');
    const searchInput = document.getElementById('search-input');
    const filterTypeTags = document.getElementById('filter-type-tags');
    const timelineStream = document.getElementById('timeline-stream');
    const cacheStatus = document.getElementById('cache-status');
    const lastUpdated = document.getElementById('last-updated');
    const feedWarning = document.getElementById('feed-warning');
    const warningText = document.getElementById('warning-text');
    const emptyState = document.getElementById('empty-state');
    
    // Stats elements
    const countAll = document.getElementById('count-all');
    const countFeature = document.getElementById('count-feature');
    const countAnnouncement = document.getElementById('count-announcement');
    const countIssue = document.getElementById('count-issue');
    const countDeprecated = document.getElementById('count-deprecated');
    const countGeneral = document.getElementById('count-general');
    const statDaysCount = document.getElementById('stat-days-count');
    const statUpdatesCount = document.getElementById('stat-updates-count');
    
    // Progress bar elements
    const pbFeature = document.getElementById('pb-feature');
    const pbAnnouncement = document.getElementById('pb-announcement');
    const pbIssue = document.getElementById('pb-issue');
    const pbDeprecated = document.getElementById('pb-deprecated');
    const pbGeneral = document.getElementById('pb-general');
    
    // Modal Elements
    const tweetModal = document.getElementById('tweet-modal');
    const modalClose = document.getElementById('modal-close');
    const modalBadgeType = document.getElementById('modal-badge-type');
    const modalPreviewDate = document.getElementById('modal-preview-date');
    const modalUpdateContent = document.getElementById('modal-update-content');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCounter = document.getElementById('char-counter');
    const charWarning = document.getElementById('char-warning');
    const btnModalCancel = document.getElementById('btn-modal-cancel');
    const btnModalTweet = document.getElementById('btn-modal-tweet');
    
    // Active modal data
    let currentShareUpdate = null;
    let currentShareEntry = null;

    // Initialize application
    loadReleaseNotes();
    
    // Event Listeners
    btnRefresh.addEventListener('click', () => refreshReleaseNotes());
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        renderTimeline();
    });
    
    // Filter tags delegation
    filterTypeTags.addEventListener('click', (e) => {
        const button = e.target.closest('.filter-tag');
        if (!button) return;
        
        // Remove active class from all tags, add to clicked
        document.querySelectorAll('.filter-tag').forEach(tag => tag.classList.remove('active'));
        button.classList.add('active');
        
        activeTypeFilter = button.dataset.type;
        renderTimeline();
    });

    // Close Modal Events
    modalClose.addEventListener('click', closeShareModal);
    btnModalCancel.addEventListener('click', closeShareModal);
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) closeShareModal();
    });
    
    // Tweet text change listener for char counting
    tweetTextarea.addEventListener('input', () => {
        updateCharCount();
    });
    
    // Send Tweet
    btnModalTweet.addEventListener('click', publishTweet);

    // Fetch release notes (with loading indicator)
    async function loadReleaseNotes(forceRefresh = false) {
        showLoadingState();
        
        const url = forceRefresh ? '/api/notes?refresh=true' : '/api/notes';
        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Server returned code ${response.status}`);
            }
            
            feedData = await response.json();
            
            // Handle warnings
            if (feedData.warning) {
                feedWarning.classList.remove('hidden');
                warningText.textContent = feedData.warning;
            } else {
                feedWarning.classList.add('hidden');
            }
            
            // Render UI
            updateMetadata(feedData);
            calculateStats(feedData);
            renderTimeline();
            
        } catch (error) {
            console.error('Error fetching release notes:', error);
            showToast(error.message || 'Failed to load release notes.', 'error');
            
            // Render empty state if we have no feed data
            if (!feedData) {
                timelineStream.innerHTML = '';
                emptyState.classList.remove('hidden');
            }
        } finally {
            hideLoadingState();
        }
    }

    // Refresh button logic
    async function refreshReleaseNotes() {
        const iconRefresh = btnRefresh.querySelector('.icon-refresh');
        const iconSpinner = btnRefresh.querySelector('.icon-spinner');
        
        btnRefresh.disabled = true;
        iconRefresh.classList.add('hidden');
        iconSpinner.classList.remove('hidden');
        
        showToast('Fetching latest BigQuery release notes...', 'info');
        
        try {
            const response = await fetch('/api/refresh', { method: 'POST' });
            if (!response.ok) {
                throw new Error(`Failed to refresh (Status: ${response.status})`);
            }
            
            feedData = await response.json();
            
            if (feedData.warning) {
                feedWarning.classList.remove('hidden');
                warningText.textContent = feedData.warning;
                showToast('Refreshed with issues. Showing cache.', 'error');
            } else {
                feedWarning.classList.add('hidden');
                showToast('Release notes successfully updated!', 'success');
            }
            
            updateMetadata(feedData);
            calculateStats(feedData);
            renderTimeline();
            
        } catch (error) {
            console.error('Error refreshing release notes:', error);
            showToast('Failed to refresh feed: ' + error.message, 'error');
        } finally {
            btnRefresh.disabled = false;
            iconRefresh.classList.remove('hidden');
            iconSpinner.classList.add('hidden');
        }
    }

    // Show loading skeleton
    function showLoadingState() {
        timelineStream.innerHTML = `
            <div class="skeleton-feed">
                <div class="skeleton-card"></div>
                <div class="skeleton-card"></div>
                <div class="skeleton-card"></div>
            </div>
        `;
        emptyState.classList.add('hidden');
    }

    function hideLoadingState() {
        // Handled inside renderTimeline
    }

    // Helper: Toast Notifications
    function showToast(message, type = 'success') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        
        // Pick SVG icon based on type
        let iconSvg = '';
        if (type === 'success') {
            iconSvg = `<svg viewBox="0 0 24 24" width="18" height="18" style="color: var(--color-feature)"><path fill="currentColor" d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>`;
        } else if (type === 'error') {
            iconSvg = `<svg viewBox="0 0 24 24" width="18" height="18" style="color: var(--color-issue)"><path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>`;
        } else {
            iconSvg = `<svg viewBox="0 0 24 24" width="18" height="18" style="color: var(--primary)"><path fill="currentColor" d="M11 17h2v-6h-2v6zm1-15C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/></svg>`;
        }
        
        toast.innerHTML = `
            ${iconSvg}
            <span>${message}</span>
        `;
        
        container.appendChild(toast);
        
        // Remove toast after 3.5 seconds
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(50px)';
            toast.style.transition = 'all 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 3500);
    }

    // Helper: Strip HTML tags
    function stripHtml(html) {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        return doc.body.textContent || "";
    }

    // Parse and format feed timestamp
    function updateMetadata(data) {
        // Cache Badge status
        if (data.from_cache) {
            cacheStatus.className = 'cache-badge status-cached';
            cacheStatus.querySelector('.status-label').textContent = 'Cached';
        } else {
            cacheStatus.className = 'cache-badge status-live';
            cacheStatus.querySelector('.status-label').textContent = 'Live Feed';
        }
        
        // Last fetched date format
        if (data.last_fetched) {
            const date = new Date(data.last_fetched);
            const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            const dateStr = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
            lastUpdated.textContent = `Updated: ${dateStr} at ${timeStr}`;
        } else {
            lastUpdated.textContent = 'Last fetched: Unknown';
        }
    }

    // Calculate update counts for stats panel
    function calculateStats(data) {
        if (!data || !data.entries) return;
        
        let totalDays = data.entries.length;
        let totalUpdates = 0;
        let counts = {
            'Feature': 0,
            'Announcement': 0,
            'Issue': 0,
            'Deprecated': 0,
            'Update': 0
        };
        
        data.entries.forEach(entry => {
            if (entry.updates) {
                totalUpdates += entry.updates.length;
                entry.updates.forEach(u => {
                    if (counts[u.type] !== undefined) {
                        counts[u.type]++;
                    } else {
                        counts['Update']++;
                    }
                });
            }
        });
        
        // Update stats DOM text
        statDaysCount.textContent = totalDays;
        statUpdatesCount.textContent = totalUpdates;
        countAll.textContent = totalUpdates;
        countFeature.textContent = counts['Feature'];
        countAnnouncement.textContent = counts['Announcement'];
        countIssue.textContent = counts['Issue'];
        countDeprecated.textContent = counts['Deprecated'];
        countGeneral.textContent = counts['Update'];
        
        // Update progress bar
        if (totalUpdates > 0) {
            pbFeature.style.width = `${(counts['Feature'] / totalUpdates) * 100}%`;
            pbAnnouncement.style.width = `${(counts['Announcement'] / totalUpdates) * 100}%`;
            pbIssue.style.width = `${(counts['Issue'] / totalUpdates) * 100}%`;
            pbDeprecated.style.width = `${(counts['Deprecated'] / totalUpdates) * 100}%`;
            pbGeneral.style.width = `${(counts['Update'] / totalUpdates) * 100}%`;
        } else {
            pbFeature.style.width = '0%';
            pbAnnouncement.style.width = '0%';
            pbIssue.style.width = '0%';
            pbDeprecated.style.width = '0%';
            pbGeneral.style.width = '0%';
        }
    }

    // Renders the timeline stream applying search & filters
    function renderTimeline() {
        if (!feedData || !feedData.entries) return;
        
        timelineStream.innerHTML = '';
        let hasDisplayedAny = false;
        
        feedData.entries.forEach(entry => {
            // Filter updates within this entry
            const filteredUpdates = entry.updates.filter(update => {
                // Type Filter
                if (activeTypeFilter !== 'all') {
                    if (activeTypeFilter === 'Update' && !['Feature', 'Announcement', 'Issue', 'Deprecated'].includes(update.type)) {
                        // match fallback general updates
                    } else if (update.type !== activeTypeFilter) {
                        return false;
                    }
                }
                
                // Search Query Filter
                if (searchQuery) {
                    const plainContent = stripHtml(update.content).toLowerCase();
                    const typeText = update.type.toLowerCase();
                    const dateText = entry.date.toLowerCase();
                    
                    return plainContent.includes(searchQuery) || 
                           typeText.includes(searchQuery) || 
                           dateText.includes(searchQuery);
                }
                
                return true;
            });
            
            // If this day has updates matching our filter, render the group
            if (filteredUpdates.length > 0) {
                hasDisplayedAny = true;
                const dayGroup = document.createElement('div');
                dayGroup.className = 'day-group';
                
                // Construct cards HTML
                let cardsHtml = '';
                filteredUpdates.forEach((update, idx) => {
                    const badgeClass = getBadgeClass(update.type);
                    
                    cardsHtml += `
                        <div class="update-card" data-idx="${idx}">
                            <div class="card-meta-row">
                                <span class="type-badge ${badgeClass}">${update.type}</span>
                                <div class="card-actions">
                                    <button class="btn-action-icon btn-action-copy" title="Copy Text to Clipboard">
                                        <svg viewBox="0 0 24 24" width="14" height="14">
                                            <path fill="currentColor" d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/>
                                        </svg>
                                    </button>
                                    <button class="btn-action-icon btn-action-tweet" title="Share Draft to X / Twitter">
                                        <svg viewBox="0 0 24 24" width="14" height="14">
                                            <path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                                        </svg>
                                    </button>
                                </div>
                            </div>
                            <div class="update-body-content">
                                ${update.content}
                            </div>
                        </div>
                    `;
                });
                
                dayGroup.innerHTML = `
                    <div class="timeline-dot"></div>
                    <div class="day-header">
                        <h2 class="day-title">${entry.date}</h2>
                        <a href="${entry.link}" target="_blank" class="day-link-anchor" title="View official release documentation page">
                            <span>Google Cloud docs</span>
                            <svg viewBox="0 0 24 24" width="12" height="12">
                                <path fill="currentColor" d="M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"/>
                            </svg>
                        </a>
                    </div>
                    <div class="updates-list">
                        ${cardsHtml}
                    </div>
                `;
                
                // Add event listeners to card actions
                const actionButtons = dayGroup.querySelectorAll('.btn-action-icon');
                actionButtons.forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        const card = e.target.closest('.update-card');
                        const cardIdx = parseInt(card.dataset.idx);
                        const targetUpdate = filteredUpdates[cardIdx];
                        
                        if (btn.classList.contains('btn-action-copy')) {
                            copyUpdateToClipboard(targetUpdate, entry);
                        } else if (btn.classList.contains('btn-action-tweet')) {
                            openShareModal(targetUpdate, entry);
                        }
                    });
                });
                
                timelineStream.appendChild(dayGroup);
            }
        });
        
        // Toggle empty state visual
        if (hasDisplayedAny) {
            emptyState.classList.add('hidden');
        } else {
            emptyState.classList.remove('hidden');
        }
    }

    // Helper: Map update type to CSS badge styles
    function getBadgeClass(type) {
        switch (type) {
            case 'Feature': return 'badge-feature';
            case 'Announcement': return 'badge-announcement';
            case 'Issue': return 'badge-issue';
            case 'Deprecated': return 'badge-deprecated';
            default: return 'badge-general';
        }
    }

    // Copy plain text update to clipboard
    function copyUpdateToClipboard(update, entry) {
        const plainText = stripHtml(update.content).replace(/\s+/g, ' ').trim();
        const copyString = `BigQuery Release Note (${entry.date}) - [${update.type}]\n\n${plainText}\n\nRead more: ${entry.link}`;
        
        navigator.clipboard.writeText(copyString).then(() => {
            showToast('Copied update to clipboard!', 'success');
        }).catch(err => {
            console.error('Clipboard copy failed:', err);
            showToast('Failed to copy to clipboard.', 'error');
        });
    }

    // Modal Control: Open Twitter Share Dialog
    function openShareModal(update, entry) {
        currentShareUpdate = update;
        currentShareEntry = entry;
        
        // Configure modal view details
        modalBadgeType.className = `preview-badge ${getBadgeClass(update.type)}`;
        modalBadgeType.textContent = update.type;
        modalPreviewDate.textContent = entry.date;
        modalUpdateContent.innerHTML = update.content;
        
        // Strip text and prepare Tweet
        const plainText = stripHtml(update.content).replace(/\s+/g, ' ').trim();
        const shareUrl = entry.link || "https://cloud.google.com/bigquery/docs/release-notes";
        
        // Build optimal tweet text
        const prefix = `BigQuery Update (${entry.date}) [${update.type}]: `;
        const suffix = `\n\nRead more: ${shareUrl}`;
        
        // Twitter allows 280 characters. Let's calculate spacing. 
        // Twitter counts all URLs as 23 characters exactly.
        const staticTextLength = prefix.length + 23 + 13; // 13 is length of "\n\nRead more: " and newlines
        const availableTextSpace = 280 - staticTextLength;
        
        let trimmedDesc = plainText;
        if (plainText.length > availableTextSpace) {
            trimmedDesc = plainText.substring(0, availableTextSpace - 3) + "...";
        }
        
        tweetTextarea.value = `${prefix}${trimmedDesc}${suffix}`;
        
        // Show modal and update character counts
        tweetModal.classList.remove('hidden');
        updateCharCount();
        
        // Auto focus text area
        setTimeout(() => tweetTextarea.focus(), 100);
    }

    function closeShareModal() {
        tweetModal.classList.add('hidden');
        currentShareUpdate = null;
        currentShareEntry = null;
    }

    // Calculate Twitter/X characters remaining
    function updateCharCount() {
        const text = tweetTextarea.value;
        
        // We need to count characters correctly.
        // URLs are counted as 23 characters in X/Twitter.
        // Let's find any http:// or https:// links in the text and substitute their length to 23 for calculation.
        const urlRegex = /https?:\/\/[^\s]+/g;
        let countedLength = text.length;
        
        const urls = text.match(urlRegex) || [];
        urls.forEach(url => {
            countedLength = countedLength - url.length + 23;
        });
        
        charCounter.textContent = `${countedLength} / 280`;
        
        if (countedLength > 280) {
            charCounter.classList.add('danger');
            charWarning.classList.remove('hidden');
            btnModalTweet.disabled = true;
        } else {
            charCounter.classList.remove('danger');
            charWarning.classList.add('hidden');
            btnModalTweet.disabled = false;
        }
    }

    // Open X Share Intent window
    function publishTweet() {
        const tweetText = tweetTextarea.value;
        const xShareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
        
        window.open(xShareUrl, '_blank', 'width=550,height=420,toolbar=0,status=0');
        closeShareModal();
        showToast('Opened Twitter sharing draft!', 'success');
    }
});
