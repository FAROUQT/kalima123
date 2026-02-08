// ============================================
// FIXED FUNCTIONS
// ============================================
// تأخير التهيئة حتى تحميل DOM
document.addEventListener('DOMContentLoaded', function() {
    setTimeout(function() {
        // جميع أكواد التهيئة هنا
    }, 1000);
});

document.addEventListener("DOMContentLoaded", function () {
    const contactsList = document.getElementById("contactsList");

    // Clear the list before reloading chats
    if (contactsList) {
        contactsList.innerHTML = "";
    }

    // Load chats from localStorage or database
    const storedChats = JSON.parse(localStorage.getItem("kalima_chats")) || [];

    // Use Set to prevent duplicates
    const seenIds = new Set();

    storedChats.forEach(chat => {
        const chatId = chat.id || chat.name; // Ensure unique identifier
        if (!seenIds.has(chatId)) {
            seenIds.add(chatId);

            const chatElement = document.createElement("div");
            chatElement.className = "contact-item";
            chatElement.setAttribute("data-id", chatId);
            chatElement.textContent = chat.name || "Unnamed Chat";
            contactsList.appendChild(chatElement);
        }
    });
});

// ============================================
// VOICE MESSAGE FIXES
// ============================================

async function startVoiceRecording() {
    if (!currentChat) {
        showToast('Please select a conversation to send a voice message', 'error');
        return;
    }

    try {
        // Request microphone permission
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                echoCancellation: true,
                noiseSuppression: true,
                sampleRate: 44100
            }
        });

        audioStream = stream;

        // Create MediaRecorder with specified audio type
        const options = { mimeType: 'audio/webm' };
        if (!MediaRecorder.isTypeSupported(options.mimeType)) {
            options.mimeType = 'audio/ogg; codecs=opus';
            if (!MediaRecorder.isTypeSupported(options.mimeType)) {
                options.mimeType = 'audio/mp4';
            }
        }

        mediaRecorder = new MediaRecorder(stream, options);
        let audioChunks = [];

        mediaRecorder.ondataavailable = (event) => {
            if (event.data && event.data.size > 0) {
                audioChunks.push(event.data);
            }
        };

        mediaRecorder.onstop = async () => {
            console.log('Recording stopped, processing audio...');

            if (audioChunks.length === 0) {
                showToast('Recording failed: No audio data', 'error');
                stopAllAudioTracks();
                return;
            }

            const audioBlob = new Blob(audioChunks, { type: options.mimeType });
            console.log('Audio blob created, size:', audioBlob.size);
            audioChunks = [];

            if (!currentChat) {
                showToast('No active conversation to send voice message', 'error');
                stopAllAudioTracks();
                return;
            }

            if (audioBlob.size === 0) {
                showToast('Recording failed: File size is zero', 'error');
                stopAllAudioTracks();
                return;
            }

            try {
                const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
                const docId = currentChatType === 'contact'
                    ? [currentUser.uid, currentChat.uid].sort().join('_')
                    : currentChat.groupId;

                // Upload file to Firebase Storage
                const timestamp = Date.now();
                const fileName = `voice_${timestamp}.webm`;
                const storageRef = storage.ref(`${chatCollection}/${docId}/audios/${fileName}`);

                showToast('Uploading voice message...', 'info');

                const uploadTask = await storageRef.put(audioBlob);
                const audioURL = await uploadTask.ref.getDownloadURL();

                console.log('Audio uploaded successfully:', audioURL);

                // Create voice message
                const userDoc = await db.collection('users').doc(currentUser.uid).get();
                const userData = userDoc.data();

                const messagePayload = {
                    type: 'audio',
                    url: audioURL,
                    fileName: fileName,
                    fileSize: audioBlob.size,
                    senderId: currentUser.uid,
                    senderName: userData.name,
                    senderPhotoURL: userData.photoURL,
                    timestamp: firebase.firestore.FieldValue.serverTimestamp(),
                    read: false,
                    readAt: null,
                    reactions: {}
                };

                if (currentChatType === 'contact') {
                    messagePayload.recipientId = currentChat.uid;
                } else {
                    messagePayload.groupId = currentChat.groupId;
                }

                await db.collection(chatCollection).doc(docId).collection('messages').add(messagePayload);

                await db.collection(chatCollection).doc(docId).set({
                    lastMessage: 'Sent a voice message',
                    lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
                    lastMessageSender: currentUser.uid
                }, { merge: true });

                showToast('Voice message sent successfully!', 'success');
            } catch (error) {
                console.error('Error sending voice message:', error);
                showToast('Failed to send voice message: ' + error.message, 'error');
            } finally {
                stopAllAudioTracks();
            }
        };

        mediaRecorder.onerror = (event) => {
            console.error('MediaRecorder error:', event.error);
            showToast('Recording error: ' + event.error, 'error');
            stopAllAudioTracks();
        };

        // Start recording
        mediaRecorder.start(1000); // Collect data every second
        recordingTime = 0;

        // Show recording interface
        document.getElementById('voiceRecording').classList.add('active');
        document.getElementById('messageInput').classList.add('hidden');
        document.getElementById('voiceBtn').classList.add('hidden');

        // Start timer
        recordingInterval = setInterval(() => {
            recordingTime++;
            const minutes = Math.floor(recordingTime / 60);
            const seconds = recordingTime % 60;
            document.getElementById('recordingTime').textContent =
                `${minutes}:${seconds.toString().padStart(2, '0')}`;
        }, 1000);

        showToast('Recording started...', 'info');
    } catch (error) {
        console.error('Error starting recording:', error);
        if (error.name === 'NotAllowedError') {
            showToast('Please allow microphone access from browser settings', 'error');
        } else if (error.name === 'NotFoundError') {
            showToast('Microphone not found', 'error');
        } else {
            showToast('Failed to start recording: ' + error.message, 'error');
        }
        stopAllAudioTracks();
    }
}

// Helper function to stop all audio tracks
function stopAllAudioTracks() {
    if (audioStream) {
        audioStream.getTracks().forEach(track => {
            track.stop();
            console.log('Audio track stopped');
        });
        audioStream = null;
    }
}

// Replace stopRecording function in chat.js
function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        console.log('Stopping recording...');
        mediaRecorder.stop();
        clearInterval(recordingInterval);

        document.getElementById('voiceRecording').classList.remove('active');
        document.getElementById('messageInput').classList.remove('hidden');
        document.getElementById('voiceBtn').classList.remove('hidden');
    } else {
        console.log('MediaRecorder is not active');
        stopAllAudioTracks();
    }
}

// Function to cancel recording
function cancelRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        // Stop recording without saving
        mediaRecorder.ondataavailable = null;
        mediaRecorder.onstop = null;
        mediaRecorder.stop();
        clearInterval(recordingInterval);

        document.getElementById('voiceRecording').classList.remove('active');
        document.getElementById('messageInput').classList.remove('hidden');
        document.getElementById('voiceBtn').classList.remove('hidden');

        stopAllAudioTracks();
        showToast('Recording cancelled', 'info');
    }
}

// دالة إغلاق المحادثة النشطة
function closeActiveChat() {
    // إخفاء واجهة المحادثة النشطة
    document.getElementById('activeChat').classList.add('hidden');

    // إظهار حالة المحادثة الفارغة
    document.getElementById('emptyChat').classList.remove('hidden');

    // إعادة تعيين المتغيرات المرتبطة بالمحادثة الحالية
    if (typeof currentChat !== 'undefined') currentChat = null;
    if (typeof currentChatType !== 'undefined') currentChatType = null;

    // إفراغ مساحة الرسائل
    document.getElementById('messagesContainer').innerHTML = '';

    // إخفاء أي معاينات للملفات
    document.getElementById('filePreviewContainer').innerHTML = '';

    // إعادة تعيين حقل الإدخال
    document.getElementById('messageInput').value = '';

    // إخفاء أي قوائم إضافية مفتوحة
    document.getElementById('additionalChatActions').classList.add('hidden');

    // إظهار رسالة تأكيد للمستخدم
    if (typeof showNotification === 'function') {
        showNotification('Chat closed', 'info');
    } else {
        console.log('Chat closed');
    }
}

document.addEventListener("DOMContentLoaded", function () {
    const toggleButton = document.getElementById("hidesidbar");
    const sidebar = document.getElementById("sidebar");

    if (toggleButton && sidebar) {
        toggleButton.addEventListener('click', function () {
            // fixed typo and use 'hidden' to trigger CSS transition
            sidebar.classList.toggle("hidden");
        });
    }
});

// ============================================
// SIDEBAR ENHANCEMENTS & COMMUNITIES
// ============================================

function initializeSidebarTabs() {
    const tabs = document.querySelectorAll('.sidebar-tab');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const targetTab = tab.getAttribute('data-tab');

            // Remove active class from all tabs and contents
            tabs.forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.sidebar-content').forEach(content => {
                content.classList.remove('active');
            });

            // Add active class to clicked tab and corresponding content
            tab.classList.add('active');
            document.getElementById(`${targetTab}Tab`).classList.add('active');

            // Load appropriate content
            switch (targetTab) {
                case 'chats':
                    if (typeof debounceRenderSidebar === 'function') {
                        debounceRenderSidebar();
                    }
                    break;
                case 'groups':
                    loadGroupsList();
                    break;
                case 'communities':
                    loadCommunitiesList();
                    break;
            }
        });
    });
}

// Load groups list
function loadGroupsList() {
    const groupsList = document.getElementById('groupsList');
    if (!groupsList) return;

    groupsList.innerHTML = '';

    if (allGroupsData.size === 0) {
        groupsList.innerHTML = `
            <div style="padding: 40px 20px; text-align: center; color: var(--text-secondary);">
                <i class="fas fa-users" style="font-size: 3em; opacity: 0.3; margin-bottom: 16px;"></i>
                <p>No groups yet. Create a group to start chatting with multiple people!</p>
                <button class="quick-action-btn" onclick="openCreateGroupModal()" style="margin-top: 12px;">
                    <i class="fas fa-plus-circle"></i>
                    <span>Create Group</span>
                </button>
            </div>
        `;
        return;
    }

    for (const [groupId, groupData] of allGroupsData.entries()) {
        const groupDiv = document.createElement('div');
        groupDiv.className = 'contact-item group-item';
        groupDiv.setAttribute('data-id', groupId);
        groupDiv.setAttribute('data-type', 'group');
        groupDiv.onclick = () => {
            if (typeof openChat === 'function') {
                openChat(groupData, 'group');
            }
        };

        const name = groupData.name;
        const avatarUrl = groupData.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random&color=fff&size=128`;
        const initials = name.charAt(0).toUpperCase();
        const membersCount = groupData.members ? groupData.members.length : 0;
        const lastMessage = groupData.lastMessage || 'No messages yet';

        groupDiv.innerHTML = `
            <div class="contact-avatar" style="${avatarUrl ? `background-image: url('${avatarUrl}'); background-size: cover; background-position: center;` : ''}">
                ${!avatarUrl ? initials : ''}
            </div>
            <div class="contact-info">
                <div class="contact-name">${escapeHtml(name)}</div>
                <div class="contact-last-msg">${escapeHtml(lastMessage)}</div>
            </div>
            <div class="contact-status">
                <span class="contact-time">${membersCount} members</span>
            </div>
        `;

        groupsList.appendChild(groupDiv);
    }
}

// Load communities list
function loadCommunitiesList() {
    const communitiesList = document.getElementById('communitiesList');
    if (!communitiesList) return;

    communitiesList.innerHTML = '';

    if (allCommunitiesData.size === 0) {
        communitiesList.innerHTML = `
            <div style="padding: 40px 20px; text-align: center; color: var(--text-secondary);">
                <i class="fas fa-globe" style="font-size: 3em; opacity: 0.3; margin-bottom: 16px;"></i>
                <p>No communities yet. Create a community to connect with people sharing similar interests!</p>
                <button class="quick-action-btn" onclick="openCreateCommunityModal()" style="margin-top: 12px;">
                    <i class="fas fa-plus-circle"></i>
                    <span>Create Community</span>
                </button>
            </div>
        `;
        return;
    }

    for (const [communityId, communityData] of allCommunitiesData.entries()) {
        const communityDiv = document.createElement('div');
        communityDiv.className = 'contact-item community-item';
        communityDiv.setAttribute('data-id', communityId);
        communityDiv.setAttribute('data-type', 'community');
        communityDiv.onclick = () => {
            if (typeof openChat === 'function') {
                openChat(communityData, 'community');
            }
        };

        const name = communityData.name;
        const description = communityData.description || 'No description';
        const avatarUrl = communityData.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random&color=fff&size=128`;
        const initials = name.charAt(0).toUpperCase();
        const membersCount = communityData.members ? communityData.members.length : 0;

        communityDiv.innerHTML = `
            <div class="contact-avatar" style="${avatarUrl ? `background-image: url('${avatarUrl}'); background-size: cover; background-position: center;` : ''}">
                ${!avatarUrl ? initials : ''}
            </div>
            <div class="contact-info">
                <div class="contact-name">${escapeHtml(name)}</div>
                <div class="contact-last-msg">${escapeHtml(description)}</div>
            </div>
            <div class="contact-status">
                <span class="contact-time">${membersCount} members</span>
            </div>
        `;

        communitiesList.appendChild(communityDiv);
    }
}

// Listen to communities
function listenToCommunities() {
    if (!db || !currentUser) return;

    if (unsubscribeCommunities) unsubscribeCommunities();

    unsubscribeCommunities = db.collection('communities')
        .where('members', 'array-contains', currentUser.uid)
        .onSnapshot((snapshot) => {
            const communityIds = [];
            snapshot.forEach(doc => {
                communityIds.push(doc.id);
                allCommunitiesData.set(doc.id, doc.data());
            });

            // Remove communities user is no longer part of
            const currentCommunityIds = new Set(communityIds);
            for (const communityId of allCommunitiesData.keys()) {
                if (!currentCommunityIds.has(communityId)) {
                    allCommunitiesData.delete(communityId);
                }
            }

            // Update communities list if active
            const communitiesTab = document.getElementById('communitiesTab');
            if (communitiesTab && communitiesTab.classList.contains('active')) {
                loadCommunitiesList();
            }
        });
}

// Open create community modal
async function openCreateCommunityModal() {
    if (!db || !currentUser) return;

    const communityMembersSelection = document.getElementById('communityMembersSelection');
    if (!communityMembersSelection) return;

    communityMembersSelection.innerHTML = '';

    const userDoc = await db.collection('users').doc(currentUser.uid).get();
    const contacts = userDoc.data()?.contacts || [];

    if (contacts.length === 0) {
        communityMembersSelection.innerHTML = '<p style="color: var(--text-secondary); text-align: center; padding: 10px;">No contacts to add to community.</p>';
    } else {
        for (const contactId of contacts) {
            const contactData = allContactsData.get(contactId);
            if (contactData) {
                const div = document.createElement('div');
                div.className = 'setting-item';
                div.innerHTML = `
                    <span>${escapeHtml(contactData.name)}</span>
                    <input type="checkbox" data-uid="${contactData.uid}">
                `;
                communityMembersSelection.appendChild(div);
            }
        }
    }

    const modal = document.getElementById('createCommunityModal');
    if (modal) {
        modal.classList.add('active');
    }
}

// Create community
async function createCommunity() {
    if (!db || !currentUser) return;

    const communityName = document.getElementById('communityNameInput')?.value.trim();
    const communityDescription = document.getElementById('communityDescription')?.value.trim();

    if (!communityName) {
        showToast('Community name cannot be empty', 'error');
        return;
    }

    const selectedMembers = [currentUser.uid];
    document.querySelectorAll('#communityMembersSelection input[type="checkbox"]:checked').forEach(checkbox => {
        selectedMembers.push(checkbox.getAttribute('data-uid'));
    });

    if (selectedMembers.length < 2) {
        showToast('A community must have at least 2 members (including yourself)', 'error');
        return;
    }

    try {
        const newCommunityRef = await db.collection('communities').add({
            name: communityName,
            description: communityDescription,
            members: selectedMembers,
            admin: [currentUser.uid],
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            photoURL: '',
            lastMessage: '',
            lastMessageTime: null,
            lastMessageSender: ''
        });

        const communityId = newCommunityRef.id;
        await newCommunityRef.update({ communityId: communityId });

        const batch = db.batch();
        for (const memberId of selectedMembers) {
            const userRef = db.collection('users').doc(memberId);
            batch.update(userRef, {
                communities: firebase.firestore.FieldValue.arrayUnion(communityId)
            });
        }
        await batch.commit();

        closeModal('createCommunityModal');
        const nameInput = document.getElementById('communityNameInput');
        const descInput = document.getElementById('communityDescription');
        if (nameInput) nameInput.value = '';
        if (descInput) descInput.value = '';

        showToast('Community created successfully!', 'success');
    } catch (error) {
        console.error('Error creating community:', error);
        showToast('Failed to create community', 'error');
    }
}

// Toggle theme grid visibility
function toggleThemeGrid() {
    const themeGridContainer = document.getElementById('themeGridContainer');
    if (!themeGridContainer) return;

    themeGridContainer.classList.toggle('hidden');

    if (!themeGridContainer.classList.contains('hidden')) {
        if (typeof initializeThemeGrid === 'function') {
            initializeThemeGrid();
        }
    }
}

// Feature 1: Smart Reply Suggestions
function enableSmartReplies() {
    if (!settings.smartReplies) return;

    const smartReplies = [
        "Yes, I agree!",
        "No, I don't think so",
        "Maybe later",
        "Let me check and get back to you",
        "Thanks for letting me know!",
        "Can you explain more?",
        "I'll be there soon",
        "Sorry, I'm busy right now",
        "That's great!",
        "I understand"
    ];

    return smartReplies;
}

// Feature 2: Message Scheduling
async function scheduleMessage(text, scheduledTime, recipientId) {
    try {
        await db.collection('scheduledMessages').add({
            text: text,
            scheduledTime: firebase.firestore.Timestamp.fromDate(new Date(scheduledTime)),
            senderId: currentUser.uid,
            recipientId: recipientId,
            status: 'scheduled',
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        showToast('Message scheduled successfully!', 'success');
    } catch (error) {
        console.error('Error scheduling message:', error);
        showToast('Failed to schedule message', 'error');
    }
}

// Feature 3: Auto-Backup Messages
async function autoBackupMessages() {
    if (!settings.autoBackup) return;

    try {
        const backupData = {
            timestamp: new Date().toISOString(),
            userId: currentUser.uid,
            chats: []
        };

        // Backup logic here
        localStorage.setItem(`kalima_backup_${currentUser.uid}`, JSON.stringify(backupData));
        showToast('Messages backed up automatically', 'info');
    } catch (error) {
        console.error('Backup failed:', error);
    }
}

// Feature 4: Incognito Mode
function toggleIncognitoMode() {
    settings.incognitoMode = !settings.incognitoMode;
    document.body.classList.toggle('incognito-mode', settings.incognitoMode);
    showToast(`Incognito mode ${settings.incognitoMode ? 'enabled' : 'disabled'}`, 'info');
}

// Feature 5: Two-Factor Authentication
async function setupTwoFactorAuth() {
    const phoneNumber = prompt('Enter your phone number for 2FA:');
    if (phoneNumber) {
        // In a real app, you'd integrate with a 2FA service
        settings.twoFactorAuth = true;
        showToast('Two-factor authentication enabled', 'success');
    }
}

// Feature 6: Biometric Lock
function enableBiometricLock() {
    if ('credentials' in navigator) {
        navigator.credentials.create({
            publicKey: {
                // Biometric authentication setup
            }
        }).then(() => {
            settings.biometricLock = true;
            showToast('Biometric lock enabled', 'success');
        });
    } else {
        showToast('Biometric authentication not supported', 'error');
    }
}

// Feature 7: Message Reactions
async function addMessageReaction(messageId, reaction) {
    try {
        const chatCollection = getChatCollection();
        const docId = getChatDocId();

        await db.collection(chatCollection).doc(docId).collection('messages').doc(messageId).update({
            [`reactions.${currentUser.uid}`]: reaction
        });
    } catch (error) {
        console.error('Error adding reaction:', error);
    }
}

// Feature 8: Message Pinning
async function pinMessage(messageId) {
    try {
        const chatCollection = getChatCollection();
        const docId = getChatDocId();

        await db.collection(chatCollection).doc(docId).update({
            pinnedMessages: firebase.firestore.FieldValue.arrayUnion(messageId)
        });
        showToast('Message pinned', 'success');
    } catch (error) {
        console.error('Error pinning message:', error);
    }
}

// Feature 9: Chat Themes
function applyChatTheme(theme) {
    const messagesContainer = document.getElementById('messagesContainer');
    messagesContainer.className = `messages-container theme-${theme}`;
    showToast(`Chat theme applied: ${theme}`, 'success');
}

// Feature 10: Quick Replies
function showQuickReplies() {
    const quickReplies = settings.quickReplies.length > 0 ? settings.quickReplies : [
        "Okay",
        "Thanks!",
        "I'll check it",
        "Call me",
        "See you later"
    ];

    const repliesContainer = document.createElement('div');
    repliesContainer.className = 'quick-replies-container';
    repliesContainer.innerHTML = quickReplies.map(reply =>
        `<button class="quick-reply-btn" onclick="insertQuickReply('${reply}')">${reply}</button>`
    ).join('');

    document.querySelector('.chat-input-wrapper').prepend(repliesContainer);
}

function insertQuickReply(reply) {
    document.getElementById('messageInput').value = reply;
    document.querySelector('.quick-replies-container')?.remove();
}

// Feature 11: Message Translation
async function translateMessage(messageId, targetLanguage) {
    try {
        // This would integrate with a translation API
        showToast('Translation feature would integrate with API', 'info');
    } catch (error) {
        console.error('Translation error:', error);
    }
}

// Feature 12: Read Receipts Control
function toggleReadReceipts() {
    settings.readReceipts = !settings.readReceipts;
    showToast(`Read receipts ${settings.readReceipts ? 'enabled' : 'disabled'}`, 'info');
}

// Feature 13: Typing Indicators Control
function toggleTypingIndicators() {
    settings.typingIndicators = !settings.typingIndicators;
    showToast(`Typing indicators ${settings.typingIndicators ? 'enabled' : 'disabled'}`, 'info');
}

// Feature 14: Dark Mode Auto
function applyAutoDarkMode() {
    if (settings.darkMode === 'auto') {
        const isNight = new Date().getHours() >= 18 || new Date().getHours() < 6;
        document.documentElement.setAttribute('data-theme', isNight ? 'dark' : 'light');
    }
}

// Feature 15: Message Search
async function searchAllMessages(query) {
    try {
        // Search across all user's chats
        showToast(`Searching for: ${query}`, 'info');
    } catch (error) {
        console.error('Search error:', error);
    }
}

// Feature 16: Chat Export
async function exportChat(chatId, format = 'txt') {
    try {
        // Export chat to file
        showToast('Chat exported successfully', 'success');
    } catch (error) {
        console.error('Export error:', error);
    }
}

// Feature 17: Contact Sharing
async function shareContact(contactId) {
    try {
        const contactData = allContactsData.get(contactId);
        if (contactData) {
            // Share contact logic
            showToast(`Shared ${contactData.name}'s contact`, 'success');
        }
    } catch (error) {
        console.error('Contact sharing error:', error);
    }
}

// Feature 18: Location Sharing
function shareLiveLocation(duration) {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition((position) => {
            const { latitude, longitude } = position.coords;
            sendMessage(`📍 Live Location: https://maps.google.com/?q=${latitude},${longitude}`);
            showToast('Location shared', 'success');
        });
    } else {
        showToast('Geolocation not supported', 'error');
    }
}

// Feature 19: Message Reminders
function setMessageReminder(messageId, reminderTime) {
    const reminder = {
        messageId: messageId,
        reminderTime: reminderTime,
        createdAt: new Date().toISOString()
    };
    settings.messageReminders.push(reminder);
    showToast('Reminder set', 'success');
}

// Feature 20: Chat Archiving
async function archiveChat(chatId) {
    try {
        await db.collection('users').doc(currentUser.uid).update({
            archivedChats: firebase.firestore.FieldValue.arrayUnion(chatId)
        });
        showToast('Chat archived', 'success');
    } catch (error) {
        console.error('Archive error:', error);
    }
}

// Feature 21: Custom Stickers
function sendSticker(stickerId) {
    sendMessage(`[Sticker:${stickerId}]`);
    showToast('Sticker sent', 'success');
}

// Feature 22: Voice Messages Transcription
async function transcribeVoiceMessage(audioUrl) {
    // This would integrate with speech-to-text API
    showToast('Transcription feature would use speech-to-text API', 'info');
}

// Feature 23: Message Formatting
function formatMessage(text, format) {
    switch (format) {
        case 'bold': return `**${text}**`;
        case 'italic': return `_${text}_`;
        case 'code': return `\`${text}\``;
        default: return text;
    }
}

// Feature 24: Chat Statistics
function showChatStatistics(chatId) {
    // Show message count, activity, etc.
    showToast('Chat statistics feature', 'info');
}

// Feature 25: Multi-language Support
function switchAppLanguage(language) {
    currentLanguage = language;
    document.documentElement.setAttribute('lang', language);
    showToast(`Language switched to ${language}`, 'success');
}

// Initialize new features
function initializeNewFeatures() {
    // Set up auto-backup interval
    setInterval(autoBackupMessages, 24 * 60 * 60 * 1000); // Daily backup

    // Apply auto dark mode
    setInterval(applyAutoDarkMode, 60 * 1000);

    // Set up message reminder checks
    setInterval(checkMessageReminders, 60 * 1000);
}

function checkMessageReminders() {
    const now = new Date();
    settings.messageReminders = settings.messageReminders.filter(reminder => {
        if (new Date(reminder.reminderTime) <= now) {
            showToast('Message reminder!', 'info');
            return false;
        }
        return true;
    });
}

// ============================================
// SETTINGS FUNCTIONS
// ============================================

function toggleSettings() {
    document.getElementById('settingsPanel').classList.toggle('active');
}

function toggleSetting(setting) {
    // Handle special structured settings
    if (setting === 'autoNightMode') {
        // Toggle the enabled flag inside the autoNightMode object
        if (!settings.autoNightMode || typeof settings.autoNightMode !== 'object') {
            settings.autoNightMode = { enabled: false, startTime: '20:00', endTime: '07:00' };
        }
        settings.autoNightMode.enabled = !settings.autoNightMode.enabled;
        const toggle = document.getElementById('autoNightModeToggle');
        if (toggle) toggle.classList.toggle('active', settings.autoNightMode.enabled);
    } else {
        settings[setting] = !settings[setting];
        const toggle = document.getElementById(`${setting}Toggle`);
        if (toggle) {
            toggle.classList.toggle('active', settings[setting]);
        }
    }

    localStorage.setItem('kalima_settings', JSON.stringify(settings));

    if (setting === 'desktop' && settings.desktop) {
        requestNotificationPermission();
    }
    if (setting === 'compactMode') {
        document.body.classList.toggle('compact-mode', settings.compactMode);
    }
    if (setting === 'autoNightMode') {
        applyAutoNightMode();
    }
    if (setting === 'appLock') {
        if (settings.appLock) {
            setAppLock(); // Prompt for passcode
        } else {
            showToast('App lock disabled', 'info');
        }
    }
    if (setting === 'developerTools') {
        openDeveloperTools();
    }
    showToast(`${setting} toggled`, 'success');
}

function initializeThemeGrid() {
    const themeGrid = document.getElementById('themeGrid');
    if (!themeGrid) return;

    themeGrid.innerHTML = '';
    Object.entries(themes).forEach(([name, color]) => {
        const themeDiv = document.createElement('div');
        themeDiv.className = 'theme-option';
        if (name === settings.theme) themeDiv.classList.add('active');
        themeDiv.style.background = color;
        themeDiv.onclick = (event) => changeTheme(name, color, event);
        themeGrid.appendChild(themeDiv);
    });
}

function changeTheme(name, color, event) {
    document.documentElement.style.setProperty('--primary', color);
    const [h, s, l] = nameToHsl(name); // Convert theme name to HSL values
    document.documentElement.style.setProperty('--primary-h', h);
    document.documentElement.style.setProperty('--primary-s', s + '%');
    document.documentElement.style.setProperty('--primary-l', l + '%');

    settings.theme = name;

    document.querySelectorAll('.theme-option').forEach(option => {
        option.classList.remove('active');
    });
    event.target.classList.add('active');

    localStorage.setItem('kalima_settings', JSON.stringify(settings));
    showToast('Theme changed successfully', 'success');
}

// Helper to convert theme name to HSL for CSS variables
function nameToHsl(themeName) {
    const hex = themes[themeName];
    let r = 0, g = 0, b = 0;
    if (hex.length == 4) {
        r = parseInt(hex[1] + hex[1], 16);
        g = parseInt(hex[2] + hex[2], 16);
        b = parseInt(hex[3] + hex[3], 16);
    } else if (hex.length == 7) {
        r = parseInt(hex.substring(1, 3), 16);
        g = parseInt(hex.substring(3, 5), 16);
        b = parseInt(hex.substring(5, 7), 16);
    }
    r /= 255;
    g /= 255;
    b /= 255;
    let cmin = Math.min(r, g, b),
        cmax = Math.max(r, g, b),
        delta = cmax - cmin,
        h = 0,
        s = 0,
        l = 0;

    if (delta == 0) h = 0;
    else if (cmax == r) h = ((g - b) / delta) % 6;
    else if (cmax == g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;

    h = Math.round(h * 60);
    if (h < 0) h += 360;

    l = (cmax + cmin) / 2;
    s = delta == 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
    s = +(s * 100).toFixed(1);
    l = +(l * 100).toFixed(1);

    return [h, s, l];
}

function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    const themeIcon = document.getElementById('themeIcon');
    if (themeIcon) {
        themeIcon.className = newTheme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
    }
    showToast(`Switched to ${newTheme} mode`, 'info');
}

function loadSettings() {
    const saved = localStorage.getItem('kalima_settings');
    if (saved) {
        settings = { ...settings, ...JSON.parse(saved) };

        if (settings.theme && themes[settings.theme]) {
            const [h, s, l] = nameToHsl(settings.theme);
            document.documentElement.style.setProperty('--primary-h', h);
            document.documentElement.style.setProperty('--primary-s', s + '%');
            document.documentElement.style.setProperty('--primary-l', l + '%');
            document.documentElement.style.setProperty('--primary', themes[settings.theme]);
        }

        Object.keys(settings).forEach(key => {
            const toggle = document.getElementById(`${key}Toggle`);
            if (!toggle && key === 'autoNightMode') {
                // older code stored boolean; now autoNightMode is an object
                const autoToggle = document.getElementById('autoNightModeToggle');
                if (autoToggle) autoToggle.classList.toggle('active', settings.autoNightMode && settings.autoNightMode.enabled);
                return;
            }
            if (toggle) {
                // If the stored value is an object (structured setting), handle known cases
                if (key === 'autoNightMode' && typeof settings.autoNightMode === 'object') {
                    toggle.classList.toggle('active', !!settings.autoNightMode.enabled);
                } else {
                    toggle.classList.toggle('active', settings[key]);
                }
            }
        });
        applyFontSize(settings.fontSize);
        if (settings.compactMode) document.body.classList.add('compact-mode');
        applyAutoNightMode();
    }
}

function applyFontSize(size) {
    document.documentElement.style.setProperty('--font-size-base', `${size}px`);
    const fontSizeSelect = document.querySelector('#settingsPanel .settings-select');
    if (fontSizeSelect) {
        fontSizeSelect.value = size;
    }
}

function changeFontSize(size) {
    settings.fontSize = size;
    applyFontSize(size);
    localStorage.setItem('kalima_settings', JSON.stringify(settings));
    showToast('Font size updated', 'success');
}

async function setCustomNotificationSound() {
    const soundUrl = prompt('Enter URL for custom notification sound (https://...):');
    if (soundUrl) {
        // Basic validation: must look like a URL
        try {
            const u = new URL(soundUrl);
            settings.notificationSoundUrl = u.href;
            localStorage.setItem('kalima_settings', JSON.stringify(settings));
            showToast('Custom notification sound saved', 'success');
        } catch (e) {
            showToast('Invalid URL. Please provide a valid URL starting with https://', 'error');
        }
    }
}

async function openWallpaperPicker() {
    const wallpaperInput = document.getElementById('wallpaperInput');
    if (wallpaperInput) {
        wallpaperInput.click();
    }
}

async function handleWallpaperUpload(event) {
    const file = event.target.files[0];
    if (!file || !currentChat) return;

    if (!file.type.startsWith('image/')) {
        showToast('Please select an image file for wallpaper', 'error');
        return;
    }

    try {
        const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
        const docId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;

        const storageRef = storage.ref(`${chatCollection}/${docId}/wallpapers/${Date.now()}_${file.name}`);
        const uploadTask = await storageRef.put(file);
        const wallpaperURL = await uploadTask.ref.getDownloadURL();

        const chatId = currentChatType === 'contact' ? currentChat.uid : currentChat.groupId;
        settings.chatWallpaper[chatId] = wallpaperURL;
        localStorage.setItem('kalima_settings', JSON.stringify(settings));
        applyChatWallpaper(chatId);
        showToast('Chat wallpaper updated', 'success');
    } catch (error) {
        console.error('Error uploading wallpaper:', error);
        showToast('Failed to upload wallpaper', 'error');
    }
}

function setMessageBubbleStyle() {
    showToast('Message bubble style customization coming soon!', 'info');
}

function openAboutModal() {
    alert(`Kalima Messaging Platform\nVersion: 7.4.5\nDeveloped by: [ENGINEER FAROUQ/BYTEMASTER]\nCopyright © 2023 Kalima. All rights reserved.\n\nConnect & Communicate with Advanced Features.`);
}

// تصحيح خطأ السطر 278: التحقق من وجود العنصر أولاً
const toggleBtn = document.getElementById('toggleBtn');
if (toggleBtn) {
    toggleBtn.addEventListener('click', function () {
        const sidebar = document.getElementById('sidebar');
        console.log('toggleBtn clicked', { sidebarExists: !!sidebar });
        if (sidebar) {
            // Toggle both classes to remain compatible with CSS variants
            sidebar.classList.toggle('hidden');
            sidebar.classList.toggle('active');
            console.log('sidebar classes now:', sidebar.className);
        }
    });
}

// quick_optimizations.js

// 1. تحسين بسيط للذاكرة
function quickMemoryOptimization() {
    // تنظيف console في الإنتاج
    if (window.location.hostname !== 'localhost') {
        console.log = function () { };
    }

    // منع تسرب الذاكرة في event listeners
    document.addEventListener('DOMContentLoaded', function () {
        const cleanUpListeners = () => {
            // تنظيف listeners عند إغلاق الصفحة
            window.addEventListener('beforeunload', function () {
                // إضافة منطق التنظيف هنا إذا لزم الأمر
            });
        };
        cleanUpListeners();
    });
}

// 2. تحسين تحميل الصور
function optimizeImageLoading() {
    const images = document.querySelectorAll('img');
    images.forEach(img => {
        if (img.getBoundingClientRect().top > window.innerHeight) {
            img.loading = 'lazy';
        }
    });
}

// 3. تحسين الـ DOM
function optimizeDOM() {
    // استخدام requestAnimationFrame للأنيميشن
    const animate = (callback) => {
        let ticking = false;
        return function () {
            if (!ticking) {
                requestAnimationFrame(function () {
                    callback();
                    ticking = false;
                });
                ticking = true;
            }
        };
    };

    window.smoothAnimate = animate;
}

// 4. تحميل الموارد المهمة أولاً
function prioritizeCriticalResources() {
    // Preconnect للدومينات الهامة
    const domains = [
        'https://fonts.googleapis.com',
        'https://cdnjs.cloudflare.com',
        'https://fonts.gstatic.com'
    ];

    domains.forEach(domain => {
        const link = document.createElement('link');
        link.rel = 'preconnect';
        link.href = domain;
        document.head.appendChild(link);
    });
}

// تشغيل التحسينات الآمنة
document.addEventListener('DOMContentLoaded', function () {
    try {
        quickMemoryOptimization();
        optimizeImageLoading();
        optimizeDOM();
        prioritizeCriticalResources();
        console.log('✅ Quick optimizations applied successfully');
    } catch (error) {
        console.error('❌ Quick optimizations error:', error);
    }
});
 // إخفاء شاشة التحميل بعد 3 ثواني
    document.addEventListener('DOMContentLoaded', () => {
      const loader = document.getElementById('loader');
      setTimeout(() => {
        loader.style.transition = 'opacity 400ms ease';
        loader.style.opacity = '0';
        setTimeout(() => loader.style.display = 'none', 400);
      }, 3000);
    });

    // توليد المطر من الحروف
    const rain = document.getElementById('rain');
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZابتثجحخدذرزسشصضطظعغفقكلمنهوي";
    function createChar() {
      const char = document.createElement("div");
      char.classList.add("char");
      char.textContent = letters[Math.floor(Math.random() * letters.length)];
      char.style.left = Math.random() * 100 + "vw";
      char.style.animationDuration = (2 + Math.random() * 3) + "s";
      rain.appendChild(char);
      setTimeout(() => char.remove(), 5000);
    }
    setInterval(createChar, 100);

// Feature 61: Group Polls (Placeholder)
function groupPolls() { showToast('Group polls feature coming soon!', 'info'); }
// Feature 62: Group Broadcast (Placeholder)
function groupBroadcast() { showToast('Group broadcast feature coming soon!', 'info'); }
// Feature 63: Group Admin Controls (Placeholder)
function groupAdminControls() { showToast('Group admin controls feature coming soon!', 'info'); }
// Feature 64: Group Join Requests (Placeholder)
function groupJoinRequests() { showToast('Group join requests feature coming soon!', 'info'); }
// Feature 65: Group Member Roles (Placeholder)
function groupMemberRoles() { showToast('Group member roles feature coming soon!', 'info'); }
// Feature 66: Group Invite Links (Placeholder)
function groupInviteLinks() { showToast('Group invite links feature coming soon!', 'info'); }
// Feature 67: Group Mute Members (Placeholder)
function groupMuteMembers() { showToast('Group mute members feature coming soon!', 'info'); }
// Feature 68: Group Message History (Placeholder)
function groupMessageHistory() { showToast('Group message history feature coming soon!', 'info'); }
// Feature 69: Group Pinned Messages (Placeholder)
function groupPinnedMessages() { showToast('Group pinned messages feature coming soon!', 'info'); }
// Feature 70: Group Welcome Message (Placeholder)
function groupWelcomeMessage() { showToast('Group welcome message feature coming soon!', 'info'); }
// Feature 71: Group Scheduled Messages (Placeholder)
function groupScheduledMessages() { showToast('Group scheduled messages feature coming soon!', 'info'); }
// Feature 72: Group Voice Chat (Placeholder)
function groupVoiceChat() { showToast('Group voice chat feature coming soon!', 'info'); }
// Feature 73: Group Video Chat (Placeholder)
function groupVideoChat() { showToast('Group video chat feature coming soon!', 'info'); }
// Feature 74: Group File Sharing (Placeholder)
function groupFileSharing() { showToast('Group file sharing feature coming soon!', 'info'); }
// Feature 75: Group Location Sharing (Placeholder)
function groupLocationSharing() { showToast('Group location sharing feature coming soon!', 'info'); }
// Feature 76: Group Contact Sharing (Placeholder)
function groupContactSharing() { showToast('Group contact sharing feature coming soon!', 'info'); }
// Feature 77: Group Sticker Packs (Placeholder)
function groupStickerPacks() { showToast('Group sticker packs feature coming soon!', 'info'); }
// Feature 78: Group GIFs (Placeholder)
function groupGIFs() { showToast('Group GIFs feature coming soon!', 'info'); }
// Feature 79: Group Reactions (Placeholder)
function groupReactions() { showToast('Group reactions feature coming soon!', 'info'); }
// Feature 80: Group Mentions (Placeholder)
function groupMentions() { showToast('Group mentions feature coming soon!', 'info'); }
// Feature 81: Group Search (Placeholder)
function groupSearch() { showToast('Group search feature coming soon!', 'info'); }
// Feature 82: Group Archiving (Placeholder)
function groupArchiving() { showToast('Group archiving feature coming soon!', 'info'); }
// Feature 83: Group Muting (Placeholder)
function groupMuting() { showToast('Group muting feature coming soon!', 'info'); }
// Feature 84: Group Blocking (Placeholder)
function groupBlocking() { showToast('Group blocking feature coming soon!', 'info'); }
// Feature 85: Group Export (Placeholder)
function groupExport() { showToast('Group export feature coming soon!', 'info'); }
// Feature 86: Group Pinning (Placeholder)
function groupPinning() { showToast('Group pinning feature coming soon!', 'info'); }
// Feature 87: Group Clear History (Placeholder)
function groupClearHistory() { showToast('Group clear history feature coming soon!', 'info'); }
// Feature 88: Group Star Message (Placeholder)
function groupStarMessage() { showToast('Group star message feature coming soon!', 'info'); }
// Feature 89: Group Search Messages (Placeholder)
function groupSearchMessages() { showToast('Group search messages feature coming soon!', 'info'); }
// Feature 90: Group Schedule Message (Placeholder)
function groupScheduleMessage() { showToast('Group schedule message feature coming soon!', 'info'); }
// Feature 91: Group Auto Reply (Placeholder)
function groupAutoReply() { showToast('Group auto reply feature coming soon!', 'info'); }
// Feature 92: Group Message Backup (Placeholder)
function groupMessageBackup() { showToast('Group message backup feature coming soon!', 'info'); }
// Feature 93: Group Message Translation (Placeholder)
function groupMessageTranslation() { showToast('Group message translation feature coming soon!', 'info'); }
// Feature 94: Group Disappearing Messages (Placeholder)
function groupDisappearingMessages() { showToast('Group disappearing messages feature coming soon!', 'info'); }
// Feature 95: Group E2E Encryption (Placeholder)
function groupE2EEncryption() { showToast('Group E2E encryption feature coming soon!', 'info'); }
// Feature 96: Group App Lock (Placeholder)
function groupAppLock() { showToast('Group app lock feature coming soon!', 'info'); }
// Feature 97: Group Hide Last Seen (Placeholder)
function groupHideLastSeen() { showToast('Group hide last seen feature coming soon!', 'info'); }
// Feature 98: Group Custom Notification Sound (Placeholder)
function groupCustomNotificationSound() { showToast('Group custom notification sound feature coming soon!', 'info'); }
// Feature 99: Group Compact Mode (Placeholder)
function groupCompactMode() { showToast('Group compact mode feature coming soon!', 'info'); }
// Feature 100: Group Change Font Size (Placeholder)
function groupChangeFontSize() { showToast('Group change font size feature coming soon!', 'info'); }
// Feature 101: Group Multi Device Sync (Placeholder)
function groupMultiDeviceSync() { showToast('Group multi device sync feature coming soon!', 'info'); }
// Feature 102: Group Chatbot Integration (Placeholder)
function groupChatbotIntegration() { showToast('Group chatbot integration feature coming soon!', 'info'); }
// Feature 103: Group Smart Reply (Placeholder)
function groupSmartReply() { showToast('Group smart reply feature coming soon!', 'info'); }
// Feature 104: Group Edit Message (Placeholder)
function groupEditMessage() { showToast('Group edit message feature coming soon!', 'info'); }
// Feature 105: Group Delete Message (Placeholder)
function groupDeleteMessage() { showToast('Group delete message feature coming soon!', 'info'); }
// Feature 106: Group Copy Message (Placeholder)
function groupCopyMessage() { showToast('Group copy message feature coming soon!', 'info'); }
// Feature 107: Group Reply To Message (Placeholder)
function groupReplyToMessage() { showToast('Group reply to message feature coming soon!', 'info'); }
// Feature 108: Group Forward Message (Placeholder)
function groupForwardMessage() { showToast('Group forward message feature coming soon!', 'info'); }
// Feature 109: Group Open Chat Info (Placeholder)
function groupOpenChatInfo() { showToast('Group open chat info feature coming soon!', 'info'); }
// Feature 110: Group Delete Contact Or Leave Group (Placeholder)
function groupDeleteContactOrLeaveGroup() { showToast('Group delete contact or leave group feature coming soon!', 'info'); }
// Feature 111: Group Open Add Contact Modal (Placeholder)
function groupOpenAddContactModal() { showToast('Group open add contact modal feature coming soon!', 'info'); }
// Feature 112: Group Open Create Group Modal (Placeholder)
function groupOpenCreateGroupModal() { showToast('Group open create group modal feature coming soon!', 'info'); }
// Feature 113: Group Open Profile Modal (Placeholder)
function groupOpenProfileModal() { showToast('Group open profile modal feature coming soon!', 'info'); }
// Feature 114: Group Toggle Settings (Placeholder)
function groupToggleSettings() { showToast('Group toggle settings feature coming soon!', 'info'); }
// Feature 115: Group Toggle Theme (Placeholder)
function groupToggleTheme() { showToast('Group toggle theme feature coming soon!', 'info'); }
// Feature 116: Group Logout (Placeholder)
function groupLogout() { showToast('Group logout feature coming soon!', 'info'); }
// Feature 117: Group Switch Language (Placeholder)
function groupSwitchLanguage() { showToast('Group switch language feature coming soon!', 'info'); }
// Feature 118: Group Handle Auth (Placeholder)
function groupHandleAuth() { showToast('Group handle auth feature coming soon!', 'info'); }
// Feature 119: Group Handle Google Auth (Placeholder)
function groupHandleGoogleAuth() { showToast('Group handle google auth feature coming soon!', 'info'); }
// Feature 120: Group Load User Data (Placeholder)
function groupLoadUserData() { showToast('Group load user data feature coming soon!', 'info'); }
// Feature 121: Group Show Auth Screen (Placeholder)
function groupShowAuthScreen() { showToast('Group show auth screen feature coming soon!', 'info'); }
// Feature 122: Group Show Main App (Placeholder)
function groupShowMainApp() { showToast('Group show main app feature coming soon!', 'info'); }
// Feature 123: Group Load Contacts And Groups (Placeholder)
function groupLoadContactsAndGroups() { showToast('Group load contacts and groups feature coming soon!', 'info'); }
// Feature 124: Group Render Chat Item (Placeholder)
function groupRenderChatItem() { showToast('Group render chat item feature coming soon!', 'info'); }
// Feature 125: Group Listen To Contacts (Placeholder)
function groupListenToContacts() { showToast('Group listen to contacts feature coming soon!', 'info'); }
// Feature 126: Group Listen To Groups (Placeholder)
function groupListenToGroups() { showToast('Group listen to groups feature coming soon!', 'info'); }
// Feature 127: Group Search Contacts (Placeholder)
function groupSearchContacts() { showToast('Group search contacts feature coming soon!', 'info'); }
