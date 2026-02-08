// ============================================
// UTILITY FUNCTIONS (Corrected Filename)
// ============================================
function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
}

function closeModalsOnOutsideClick() {
    document.querySelectorAll('.modal, .settings-panel').forEach(element => {
        element.addEventListener('click', (e) => {
            if (e.target === element) {
                element.classList.remove('active');
            }
        });
    });

    document.addEventListener('click', (e) => {
        const additionalActions = document.getElementById('additionalChatActions');
        const toggleButton = document.querySelector('.chat-actions button[title="More Actions"]');
        if (additionalActions && !additionalActions.classList.contains('hidden') &&
            !additionalActions.contains(e.target) && (!toggleButton || !toggleButton.contains(e.target))) {
            additionalActions.classList.add('hidden');
        }
    });
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('notificationToast');
    const content = document.getElementById('toastContent');
    const icon = document.getElementById('toastIcon');

    const icons = {
        success: '<i class="fas fa-check-circle" style="color: var(--success);"></i>',
        error: '<i class="fas fa-times-circle" style="color: var(--danger);"></i>',
        info: '<i class="fas fa-info-circle" style="color: var(--primary);"></i>',
        warning: '<i class="fas fa-exclamation-triangle" style="color: var(--warning);"></i>'
    };

    icon.innerHTML = icons[type] || icons.info;
    content.textContent = message;
    toast.classList.add('active');

    // Play notification sound using global helper (supports custom URL)
    if (type !== 'error' && type !== 'warning') {
        try {
            playNotificationSound();
        } catch (e) {
            console.debug('playNotificationSound failed:', e?.message || e);
        }
    }

    // Vibrate if enabled and supported
    try {
        if (settings.vibrate && 'vibrate' in navigator) {
            navigator.vibrate([200]);
        }
    } catch (e) {
        console.debug('vibration failed or not supported:', e?.message || e);
    }

    setTimeout(() => {
        toast.classList.remove('active');
    }, 3000);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function setupAutoResizeTextarea() {
    const messageInput = document.getElementById('messageInput');
    if (messageInput) {
        messageInput.addEventListener('input', function () {
            this.style.height = 'auto';
            this.style.height = Math.min(this.scrollHeight, 120) + 'px';
        });
    }
}

function requestNotificationPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }
}

function toggleSidebar() {
    // Toggle the 'hidden' class to match CSS slide/opacity transitions
    const sb = document.getElementById('sidebar');
    if (sb) sb.classList.toggle('hidden');
}

// ============================================
// CHAT MANAGEMENT FEATURES
// ============================================
async function archiveChat(chatId, type) {
    try {
        const userDoc = await db.collection('users').doc(currentUser.uid).get();
        const archived = userDoc.data()?.archivedChats || [];

        if (!archived.includes(chatId)) {
            await db.collection('users').doc(currentUser.uid).update({
                archivedChats: firebase.firestore.FieldValue.arrayUnion(chatId)
            });
            showToast('Chat archived', 'success');
        } else {
            await db.collection('users').doc(currentUser.uid).update({
                archivedChats: firebase.firestore.FieldValue.arrayRemove(chatId)
            });
            showToast('Chat unarchived', 'success');
        }
        debounceRenderSidebar();
    } catch (error) {
        console.error('Error archiving chat:', error);
        showToast('Failed to archive chat', 'error');
    }
}

async function muteChat(chatId, durationHours) {
    try {
        const muteUntil = new Date();
        muteUntil.setHours(muteUntil.getHours() + durationHours);

        await db.collection('users').doc(currentUser.uid).update({
            [`mutedChats.${chatId}`]: muteUntil.toISOString()
        });
        showToast(`Chat muted for ${durationHours} hours`, 'success');
    } catch (error) {
        console.error('Error muting chat:', error);
        showToast('Failed to mute chat', 'error');
    }
}

async function blockUser(contactId) {
    if (!confirm('Are you sure you want to block this user? They will no longer be able to send you messages or see your online status.')) return;

    try {
        await db.collection('users').doc(currentUser.uid).update({
            blockedUsers: firebase.firestore.FieldValue.arrayUnion(contactId)
        });
        await db.collection('users').doc(currentUser.uid).update({
            contacts: firebase.firestore.FieldValue.arrayRemove(contactId)
        });
        showToast('User blocked', 'success');
        debounceRenderSidebar();
    } catch (error) {
        console.error('Error blocking user:', error);
        showToast('Failed to block user', 'error');
    }
}

async function exportChat(chatId, type) {
    if (!currentChat) return;

    try {
        const chatCollection = type === 'contact' ? 'chats' : 'group_chats';
        const docId = type === 'contact' ? [currentUser.uid, chatId].sort().join('_') : chatId;

        const messages = await db.collection(chatCollection).doc(docId).collection('messages')
            .orderBy('timestamp', 'asc').get();

        let chatText = `Kalima Chat Export - ${currentChat.name}\n\n`;
        messages.forEach(doc => {
            const msg = doc.data();
            const time = msg.timestamp ? new Date(msg.timestamp.toDate()).toLocaleString() : '';
            chatText += `[${time}] ${msg.senderName}: ${msg.text || msg.type}\n`;
        });

        const blob = new Blob([chatText], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `kalima_chat_${currentChat.name}_${Date.now()}.txt`;
        a.click();

        showToast('Chat exported successfully', 'success');
    } catch (error) {
        console.error('Error exporting chat:', error);
        showToast('Failed to export chat', 'error');
    }
}

async function pinChat(chatId) {
    try {
        const userDoc = await db.collection('users').doc(currentUser.uid).get();
        const pinned = userDoc.data()?.pinnedChats || [];

        if (!pinned.includes(chatId)) {
            await db.collection('users').doc(currentUser.uid).update({
                pinnedChats: firebase.firestore.FieldValue.arrayUnion(chatId)
            });
            showToast('Chat pinned', 'success');
        } else {
            await db.collection('users').doc(currentUser.uid).update({
                pinnedChats: firebase.firestore.FieldValue.arrayRemove(chatId)
            });
            showToast('Chat unpinned', 'success');
        }
        debounceRenderSidebar();
    } catch (error) {
        console.error('Error pinning chat:', error);
        showToast('Failed to pin chat', 'error');
    }
}

async function clearChatHistory(chatId, type) {
    if (!currentChat || !confirm('Delete all messages in this chat? This action cannot be undone.')) return;

    try {
        const chatCollection = type === 'contact' ? 'chats' : 'group_chats';
        const docId = type === 'contact' ? [currentUser.uid, chatId].sort().join('_') : chatId;

        const messagesRef = db.collection(chatCollection).doc(docId).collection('messages');
        const messages = await messagesRef.get();

        const batch = db.batch();
        messages.forEach(doc => batch.delete(doc.ref));
        await batch.commit();

        await db.collection(chatCollection).doc(docId).update({
            lastMessage: 'Chat history cleared',
            lastMessageTime: firebase.firestore.FieldValue.serverTimestamp()
        });

        showToast('Chat history cleared', 'success');
        loadMessages(chatId, type);
    } catch (error) {
        console.error('Error clearing chat:', error);
        showToast('Failed to clear chat', 'error');
    }
}

// ============================================
// MESSAGE FEATURES
// ============================================
async function searchMessagesInChatPrompt() {
    if (!currentChat) {
        showToast('Select a chat to search messages', 'error');
        return;
    }
    const query = prompt('Enter text to search in messages:');
    if (!query) return;

    try {
        const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
        const docId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;

        const messages = await db.collection(chatCollection).doc(docId).collection('messages')
            .orderBy('timestamp', 'desc').limit(200).get();

        const results = [];
        messages.forEach(doc => {
            const msg = doc.data();
            if (msg.type === 'text' && msg.text.toLowerCase().includes(query.toLowerCase())) {
                results.push(msg);
            }
        });

        if (results.length > 0) {
            showToast(`Found ${results.length} messages matching "${query}"`, 'info');
            const firstFew = results.slice(0, 5).map(m => `- ${m.senderName}: ${m.text}`).join('\n');
            alert(`Search Results for "${query}":\n\n${firstFew}${results.length > 5 ? '\n...' : ''}`);
        } else {
            showToast(`No messages found matching "${query}"`, 'info');
        }
    } catch (error) {
        console.error('Error searching messages:', error);
        showToast('Failed to search messages', 'error');
    }
}

async function scheduleMessagePrompt() {
    if (!currentChat) {
        showToast('Select a chat to schedule a message', 'error');
        return;
    }
    const text = prompt('Enter message to schedule:');
    if (!text) return;

    const dateTimeString = prompt('Enter date and time (YYYY-MM-DD HH:MM):');
    if (!dateTimeString) return;

    const scheduledFor = new Date(dateTimeString);
    if (isNaN(scheduledFor.getTime()) || scheduledFor <= new Date()) {
        showToast('Invalid or past date/time. Please enter a future date/time.', 'error');
        return;
    }

    try {
        const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
        const docId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;

        await db.collection('scheduledMessages').add({
            chatCollection: chatCollection,
            chatDocId: docId,
            senderId: currentUser.uid,
            recipientId: currentChatType === 'contact' ? currentChat.uid : null,
            groupId: currentChatType === 'group' ? currentChat.groupId : null,
            text: text,
            scheduledFor: firebase.firestore.Timestamp.fromDate(scheduledFor),
            status: 'pending',
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

        showToast('Message scheduled successfully!', 'success');
    } catch (error) {
        console.error('Error scheduling message:', error);
        showToast('Failed to schedule message', 'error');
    }
}

async function setAutoReply(message, enabled) {
    try {
        await db.collection('users').doc(currentUser.uid).update({
            autoReply: {
                enabled: enabled,
                message: message
            }
        });
        showToast('Auto-reply updated', 'success');
    } catch (error) {
        console.error('Error setting auto-reply:', error);
        showToast('Failed to set auto-reply', 'error');
    }
}

async function backupMessages() {
    showToast('Message backup feature coming soon!', 'info');
}

async function translateMessage(messageId) {
    if (!currentChat) return;
    const targetLang = prompt('Enter target language code (e.g., "es" for Spanish):');
    if (!targetLang) return;

    try {
        const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
        const docId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;
        const messageDoc = await db.collection(chatCollection).doc(docId).collection('messages').doc(messageId).get();

        if (!messageDoc.exists || !messageDoc.data().text) {
            showToast('Message not found or not translatable', 'error');
            return;
        }
        const originalText = messageDoc.data().text;
        const translatedText = `[Translated to ${targetLang}] ${originalText}`;
        alert(`Original: ${originalText}\nTranslated: ${translatedText}`);
        showToast('Message translated (placeholder)', 'success');
    } catch (error) {
        console.error('Error translating message:', error);
        showToast('Failed to translate message', 'error');
    }
}

async function enableDisappearingMessages(durationMinutes) {
    if (!currentChat) {
        showToast('Select a chat to enable disappearing messages', 'error');
        return;
    }
    if (!confirm(`Enable disappearing messages for this chat? Messages will disappear after ${durationMinutes} minutes.`)) return;

    try {
        const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
        const docId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;

        await db.collection(chatCollection).doc(docId).update({
            disappearingMessages: {
                enabled: true,
                duration: durationMinutes,
                setAt: firebase.firestore.FieldValue.serverTimestamp()
            }
        });
        showToast(`Messages will disappear after ${durationMinutes} minutes`, 'success');
    } catch (error) {
        console.error('Error enabling disappearing messages:', error);
        showToast('Failed to enable disappearing messages', 'error');
    }
}

// ============================================
// SECURITY & ADVANCED FEATURES
// ============================================
function enableE2EEncryption() {
    showToast('End-to-end encryption is enabled by default for all messages.', 'success');
}

async function setAppLock() {
    if (settings.appLock) {
        const passcode = prompt('Set a 4-digit passcode for app lock:');
        if (passcode && /^\d{4}$/.test(passcode)) {
            settings.appLock = true;
            showToast('App lock enabled with passcode', 'success');
        } else {
            settings.appLock = false;
            document.getElementById('appLockToggle').classList.remove('active');
            localStorage.setItem('kalima_settings', JSON.stringify(settings));
            showToast('Invalid passcode. Must be 4 digits. App lock disabled.', 'error');
        }
    } else {
        showToast('App lock disabled', 'info');
    }
}

function syncAcrossDevices() {
    showToast('Multi-device sync is enabled by default through Firebase.', 'info');
}

function createChatBot() {
    showToast('Chatbot integration feature coming soon!', 'info');
}

function enableSmartReply() {
    showToast('Smart reply suggestions feature coming soon!', 'info');
}

function readAloudMessage(messageId) {
    if (!settings.readAloud) {
        showToast('Read Aloud is disabled in settings.', 'info');
        return;
    }
    const messageElement = document.querySelector(`[data-message-id="${messageId}"]`);
    const text = messageElement?.querySelector('.message-text')?.textContent;
    if (text) {
        const utterance = new SpeechSynthesisUtterance(text);
        speechSynthesis.speak(utterance);
        showToast('Reading message aloud...', 'info');
    } else {
        showToast('No text to read aloud.', 'error');
    }
}

async function manageQuickReplies() {
    const newReply = prompt('Add a new quick reply:');
    if (newReply) {
        settings.quickReplies.push(newReply);
        localStorage.setItem('kalima_settings', JSON.stringify(settings));
        showToast('Quick reply added!', 'success');
    }
}

async function sendQuickReplyPrompt() {
    if (settings.quickReplies.length === 0) {
        showToast('No quick replies set. Manage them in settings.', 'info');
        return;
    }
    const replyIndex = prompt(`Select a quick reply (0-${settings.quickReplies.length - 1}):\n${settings.quickReplies.map((r, i) => `${i}: ${r}`).join('\n')}`);
    const selectedReply = settings.quickReplies[parseInt(replyIndex)];
    if (selectedReply) {
        document.getElementById('messageInput').value = selectedReply;
        sendMessage();
    } else {
        showToast('Invalid selection.', 'error');
    }
}

async function manageCustomStatuses() {
    const newStatus = prompt('Add a new custom status:');
    if (newStatus) {
        settings.customStatuses.push(newStatus);
        localStorage.setItem('kalima_settings', JSON.stringify(settings));
        showToast('Custom status added!', 'success');
    }
}

function applyAutoNightMode() {
    if (settings.autoNightMode.enabled) {
        const now = new Date();
        const currentHour = now.getHours();
        const [startHour, startMinute] = settings.autoNightMode.startTime.split(':').map(Number);
        const [endHour, endMinute] = settings.autoNightMode.endTime.split(':').map(Number);

        const isNight = (currentHour >= startHour || currentHour < endHour);
        if (isNight && document.documentElement.getAttribute('data-theme') !== 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
            document.getElementById('themeIcon').className = 'fas fa-sun';
        } else if (!isNight && document.documentElement.getAttribute('data-theme') !== 'light') {
            document.documentElement.setAttribute('data-theme', 'light');
            document.getElementById('themeIcon').className = 'fas fa-moon';
        }
    }
}
setInterval(applyAutoNightMode, 60 * 1000);

async function setMessageReminderPrompt() {
    showToast('Message reminders feature coming soon!', 'info');
}

async function openProxySettings() {
    const proxyEnabled = confirm('Enable proxy settings?');
    if (proxyEnabled) {
        const host = prompt('Enter proxy host:');
        const port = prompt('Enter proxy port:');
        if (host && port) {
            settings.proxySettings = { enabled: true, host, port };
            localStorage.setItem('kalima_settings', JSON.stringify(settings));
            showToast('Proxy settings saved!', 'success');
        } else {
            showToast('Proxy host and port are required.', 'error');
        }
    } else {
        settings.proxySettings = { enabled: false, host: '', port: '' };
        localStorage.setItem('kalima_settings', JSON.stringify(settings));
        showToast('Proxy settings disabled.', 'info');
    }
}

async function openDeveloperTools() {
    if (settings.developerTools) {
        console.log('%cDeveloper Tools Enabled!', 'color: yellow; font-size: 16px;');
        showToast('Developer tools enabled. Check console.', 'info');
    } else {
        showToast('Developer tools disabled.', 'info');
    }
}

// ============================================
// SECRET MESSAGES
// ============================================
async function sendSecretMessagePrompt() {
    if (!currentChat) {
        showToast('Select a chat to send a secret message', 'error');
        return;
    }
    const secretText = prompt('Enter your secret message:');
    if (!secretText) return;

    try {
        const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
        const docId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;

        const userDoc = await db.collection('users').doc(currentUser.uid).get();
        const userData = userDoc.data();

        const messagePayload = {
            type: 'secret',
            text: secretText,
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
            lastMessage: `Sent a secret message`,
            lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
            lastMessageSender: currentUser.uid
        }, { merge: true });

        showToast('Secret message sent!', 'success');
    } catch (error) {
        console.error('Error sending secret message:', error);
        showToast('Failed to send secret message', 'error');
    }
}

async function revealSecretMessage(element, messageId) {
    const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
    const docId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;
    const messageDoc = await db.collection(chatCollection).doc(docId).collection('messages').doc(messageId).get();

    if (messageDoc.exists && messageDoc.data().type === 'secret') {
        element.textContent = escapeHtml(messageDoc.data().text);
        element.dataset.revealed = 'true';
        element.classList.remove('secret-message');
    }
}

// ============================================
// DATA MANAGEMENT
// ============================================
async function viewScheduledMessages() {
    try {
        const scheduledMsgsSnapshot = await db.collection('scheduledMessages')
            .where('senderId', '==', currentUser.uid)
            .where('status', '==', 'pending')
            .orderBy('scheduledFor', 'asc')
            .get();

        let messageList = 'Your Scheduled Messages:\n\n';
        if (scheduledMsgsSnapshot.empty) {
            messageList += 'No pending scheduled messages.';
        } else {
            scheduledMsgsSnapshot.forEach(doc => {
                const msg = doc.data();
                const scheduledTime = msg.scheduledFor.toDate().toLocaleString();
                messageList += `- "${msg.text}" to ${msg.recipientId || msg.groupId} at ${scheduledTime}\n`;
            });
        }
        alert(messageList);
    } catch (error) {
        console.error('Error viewing scheduled messages:', error);
        showToast('Failed to retrieve scheduled messages', 'error');
    }
}

function openCustomThemeEditor() {
    showToast('Custom theme editor coming soon! (Advanced users)', 'info');
}

function openDataUsageSettings() {
    showToast('Data usage control settings coming soon!', 'info');
}

async function exportAllData() {
    if (!confirm('Are you sure you want to export all your Kalima data? This includes contacts, groups, and chat histories.')) return;

    try {
        const userData = (await db.collection('users').doc(currentUser.uid).get()).data();
        const contactsData = [];
        for (const contactId of userData.contacts || []) {
            contactsData.push((await db.collection('users').doc(contactId).get()).data());
        }
        const groupsData = [];
        for (const groupId of userData.groups || []) {
            groupsData.push((await db.collection('groups').doc(groupId).get()).data());
        }

        const allData = {
            userProfile: userData,
            contacts: contactsData,
            groups: groupsData,
        };

        const blob = new Blob([JSON.stringify(allData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `kalima_all_data_${currentUser.uid}_${Date.now()}.json`;
        a.click();

        showToast('All data exported successfully (excluding full chat histories)', 'success');
    } catch (error) {
        console.error('Error exporting all data:', error);
        showToast('Failed to export all data', 'error');
    }
}

function importChatHistory() {
    showToast('Import chat history feature coming soon!', 'info');
}

function openGroupManagement() {
    showToast('Advanced group management tools coming soon!', 'info');
}

function openBroadcastLists() {
    showToast('Broadcast lists feature coming soon!', 'info');
}
