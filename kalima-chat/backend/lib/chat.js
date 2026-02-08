// ============================================
// GROUP CHAT FUNCTIONS
// ============================================
async function openCreateGroupModal() {
    const groupMembersSelection = document.getElementById('groupMembersSelection');
    if (!groupMembersSelection) {
        console.error("Developer Error: Element with id 'groupMembersSelection' not found.");
        return;
    }
    groupMembersSelection.innerHTML = '';

    const userDoc = await db.collection('users').doc(currentUser.uid).get();
    const contacts = userDoc.data()?.contacts || [];

    document.getElementById('createGroupModal')?.classList.add('active');

    if (contacts.length === 0) {
        groupMembersSelection.innerHTML = '<p style="color: var(--text-secondary); text-align: center; padding: 10px;">No contacts to add to a group.</p>';
        return;
    }

    for (const contactId of contacts) {
        const contactData = allContactsData.get(contactId); // استخدام البيانات المخزنة مؤقتاً
        if (contactData) {
            const div = document.createElement('div');
            div.className = 'setting-item';
            div.innerHTML = `
                <span>${escapeHtml(contactData.name)}</span>
                <input type="checkbox" data-uid="${contactData.uid}">
            `;
            groupMembersSelection.appendChild(div);
        }
    }
}

async function createGroup() {
    const groupName = document.getElementById('groupNameInput').value.trim();
    if (!groupName) {
        showToast('Group name cannot be empty', 'error');
        return;
    }

    const selectedMembers = [currentUser.uid];
    document.querySelectorAll('#groupMembersSelection input[type="checkbox"]:checked').forEach(checkbox => {
        selectedMembers.push(checkbox.getAttribute('data-uid'));
    });

    if (selectedMembers.length < 2) {
        showToast('A group must have at least 2 members (including yourself)', 'error');
        return;
    }

    try {
        const newGroupRef = await db.collection('groups').add({
            name: groupName,
            members: selectedMembers,
            admin: [currentUser.uid],
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            photoURL: '',
            lastMessage: '',
            lastMessageTime: null,
            lastMessageSender: ''
        });

        const groupId = newGroupRef.id;
        await newGroupRef.update({ groupId: groupId });

        const batch = db.batch();
        for (const memberId of selectedMembers) {
            const userRef = db.collection('users').doc(memberId);
            batch.update(userRef, {
                groups: firebase.firestore.FieldValue.arrayUnion(groupId)
            });
        }
        await batch.commit();

        closeModal('createGroupModal');
        document.getElementById('groupNameInput').value = '';
        showToast('Group created successfully!', 'success');
        // لا حاجة لاستدعاء loadContactsAndGroups() هنا مباشرة، listenToGroups ستتكفل بالتحديث
    } catch (error) {
        console.error('Error creating group:', error);
        showToast('Failed to create group', 'error');
    }
}

// ============================================
// CHAT FUNCTIONS
// ============================================
async function openChat(chatData, type) {
    currentChat = chatData;
    currentChatType = type;

    document.getElementById('emptyChat').classList.add('hidden');
    document.getElementById('activeChat').classList.remove('hidden');

    const name = chatData.name;
    const localPhotoURL = localStorage.getItem(`profilePhoto_${chatData.uid || chatData.groupId}`);
    const avatarUrl = localPhotoURL || chatData.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random&color=fff&size=128`;
    document.getElementById('chatAvatar').src = avatarUrl;
    document.getElementById('chatUserName').textContent = name;

    if (type === 'contact') {
        document.getElementById('chatUserStatus').textContent = chatData.online ? 'Online' : 'Offline';
        document.getElementById('chatUserStatus').classList.remove('group-member-list');
        const blockUserBtn = document.getElementById('blockUserBtn');
        if (blockUserBtn) {
            blockUserBtn.style.display = 'block';
            blockUserBtn.onclick = () => blockUser(chatData.uid);
        }
    } else { // Group chat
        document.getElementById('chatUserStatus').textContent = `${chatData.members.length} members`;
        const blockUserBtn = document.getElementById('blockUserBtn');
        if (blockUserBtn) {
            blockUserBtn.style.display = 'none';
        }
    }

    document.querySelectorAll('.contact-item').forEach(item => item.classList.remove('active'));
    document.querySelector(`[data-id="${type === 'contact' ? chatData.uid : chatData.groupId}"]`)?.classList.add('active');

    loadMessages(type === 'contact' ? chatData.uid : chatData.groupId, type);
    applyChatWallpaper(type === 'contact' ? chatData.uid : chatData.groupId);

    // Close sidebar on mobile after opening chat
    if (window.innerWidth <= 768) {
        toggleSidebar();
    }
}

// Function to toggle visibility of additional chat actions
function toggleChatActions() {
    const additionalActions = document.getElementById('additionalChatActions');
    additionalActions.classList.toggle('hidden');
}

function applyChatWallpaper(chatId) {
    const messagesContainer = document.getElementById('messagesContainer');
    const wallpaperUrl = settings.chatWallpaper[chatId];
    if (wallpaperUrl) {
        messagesContainer.style.backgroundImage = `url('${wallpaperUrl}')`;
        messagesContainer.style.backgroundSize = 'cover';
        messagesContainer.style.backgroundPosition = 'center';
        messagesContainer.style.backgroundAttachment = 'fixed';
    } else {
        messagesContainer.style.backgroundImage = 'none';
    }
}

function loadMessages(chatId, type) {
    const messagesContainer = document.getElementById('messagesContainer');
    messagesContainer.innerHTML = '';

    if (unsubscribeMessages) unsubscribeMessages();

    const chatCollection = type === 'contact' ? 'chats' : 'group_chats';
    const docId = type === 'contact' ? [currentUser.uid, chatId].sort().join('_') : chatId;

    unsubscribeMessages = db.collection(chatCollection).doc(docId).collection('messages')
        .orderBy('timestamp', 'asc')
        .onSnapshot((snapshot) => {
            // Determine whether the user was near the bottom before applying updates
            const nearBottomThreshold = 150; // px
            const wasNearBottom = (messagesContainer.scrollHeight - (messagesContainer.scrollTop + messagesContainer.clientHeight)) < nearBottomThreshold;

            snapshot.docChanges().forEach((change) => {
                if (change.type === 'added') {
                    const messageData = change.doc.data();
                    messageData.id = change.doc.id;
                    renderMessage(messageData, type);

                    if (messageData.senderId !== currentUser.uid) {
                        try {
                            playNotificationSound();
                        } catch (e) {
                            console.debug('playNotificationSound failed:', e?.message || e);
                        }

                        try {
                            if (settings.vibrate && 'vibrate' in navigator) navigator.vibrate([200]);
                        } catch (e) {
                            console.debug('vibrate failed:', e?.message || e);
                        }
                    }

                    if (messageData.senderId !== currentUser.uid && !messageData.read && settings.read && type === 'contact') {
                        change.doc.ref.update({
                            read: true,
                            readAt: firebase.firestore.FieldValue.serverTimestamp()
                        });
                    }
                    if (settings.ephemeralMessages && messageData.disappearAfter) {
                        const disappearTime = messageData.timestamp.toDate().getTime() + messageData.disappearAfter * 60 * 1000;
                        if (Date.now() < disappearTime) {
                            setTimeout(() => {
                                db.collection(chatCollection).doc(docId).collection('messages').doc(messageData.id).delete();
                            }, disappearTime - Date.now());
                        } else {
                            db.collection(chatCollection).doc(docId).collection('messages').doc(messageData.id).delete();
                        }
                    }
                } else if (change.type === 'modified') {
                    const messageData = change.doc.data();
                    messageData.id = change.doc.id;
                    updateMessageInView(messageData);
                } else if (change.type === 'removed') {
                    document.querySelector(`[data-message-id="${change.doc.id}"]`)?.remove();
                }
            });

            // Only auto-scroll if the user was near the bottom before new messages arrived
            if (wasNearBottom) {
                messagesContainer.scrollTop = messagesContainer.scrollHeight;
            }
        });
}

function renderMessage(messageData, chatType) {
    const messagesContainer = document.getElementById('messagesContainer');
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${messageData.senderId === currentUser.uid ? 'sent' : 'received'}`;
    messageDiv.setAttribute('data-message-id', messageData.id);

    const senderName = messageData.senderName;
    const localPhotoURL = localStorage.getItem(`profilePhoto_${messageData.senderId}`);
    const avatarUrl = localPhotoURL || messageData.senderPhotoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(senderName)}&background=random&color=fff&size=128`;
    const time = messageData.timestamp ? new Date(messageData.timestamp.toDate()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

    let messageContentHtml = '';
    if (messageData.type === 'text') {
        messageContentHtml = `<div class="message-text">${escapeHtml(messageData.text)}</div>`;
    } else if (messageData.type === 'image') {
        messageContentHtml = `<img src="${messageData.url}" alt="Image" style="max-width: 200px; border-radius: 8px;">`;
    } else if (messageData.type === 'audio') {
        messageContentHtml = `<audio controls src="${messageData.url}"></audio>`;
    } else if (messageData.type === 'document') {
        messageContentHtml = `
            <div class="document-preview">
                <i class="fas fa-file-alt"></i>
                <a href="${messageData.url}" target="_blank" rel="noopener noreferrer">${escapeHtml(messageData.fileName || 'Document')}</a>
                <span>${(messageData.fileSize / 1024).toFixed(2)} KB</span>
            </div>
        `;
    } else if (messageData.type === 'secret') {
        messageContentHtml = `<div class="message-text secret-message" onclick="revealSecretMessage(this, '${messageData.id}')">Click to reveal secret message</div>`;
    }

    let reactionsHtml = '';
    if (messageData.reactions && Object.keys(messageData.reactions).length > 0) {
        reactionsHtml = `<div class="message-reactions">${Object.values(messageData.reactions).join('')}</div>`;
    }

    messageDiv.innerHTML = `
        <img src="${avatarUrl}" alt="" class="message-avatar">
        <div class="message-content">
            ${chatType === 'group' && messageData.senderId !== currentUser.uid ? `<div style="font-size: 0.75em; color: var(--primary); margin-bottom: 4px;">${escapeHtml(senderName)}</div>` : ''}
            <div class="message-actions">
                <button class="message-action-btn" onclick="replyToMessage('${messageData.id}')" title="Reply">
                    <i class="fas fa-reply"></i>
                </button>
                <button class="message-action-btn" onclick="openReactionPicker('${messageData.id}')" title="React">
                    <i class="fas fa-smile"></i>
                </button>
                ${messageData.senderId === currentUser.uid ? `
                    <button class="message-action-btn" onclick="editMessage('${messageData.id}', '${escapeHtml(messageData.text || '')}')" title="Edit">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="message-action-btn" onclick="deleteMessage('${messageData.id}')" title="Delete">
                        <i class="fas fa-trash"></i>
                    </button>
                ` : ''}
                <button class="message-action-btn" onclick="copyMessage('${messageData.id}')" title="Copy">
                    <i class="fas fa-copy"></i>
                </button>
                <button class="message-action-btn" onclick="forwardMessagePrompt('${messageData.id}')" title="Forward">
                    <i class="fas fa-share"></i>
                </button>
                <button class="message-action-btn" onclick="starMessage('${messageData.id}')" title="Star">
                    <i class="fas fa-star"></i>
                </button>
                ${settings.messageTranslation ? `<button class="message-action-btn" onclick="translateMessage('${messageData.id}')" title="Translate"><i class="fas fa-language"></i></button>` : ''}
                ${settings.readAloud ? `<button class="message-action-btn" onclick="readAloudMessage('${messageData.id}')" title="Read Aloud"><i class="fas fa-volume-up"></i></button>` : ''}
            </div>
            ${messageContentHtml}
            <div class="message-meta">
                <span class="message-time">${time}</span>
                ${messageData.senderId === currentUser.uid && chatType === 'contact' ? `
                    <span class="message-status">
                        ${messageData.read ? '<i class="fas fa-check-double"></i>' : '<i class="fas fa-check"></i>'}
                    </span>
                ` : ''}
            </div>
            ${reactionsHtml}
        </div>
    `;

    messagesContainer.appendChild(messageDiv);
}

async function updateMessageInView(messageData) {
    const messageElement = document.querySelector(`[data-message-id="${messageData.id}"]`);
    if (messageElement) {
        if (messageData.type === 'text' && messageData.text) {
            messageElement.querySelector('.message-text').textContent = escapeHtml(messageData.text);
        } else if (messageData.type === 'secret' && messageData.text) {
            const secretDiv = messageElement.querySelector('.secret-message');
            if (secretDiv && secretDiv.dataset.revealed === 'true') {
                secretDiv.textContent = escapeHtml(messageData.text);
            }
        }
        let reactionsHtml = '';
        if (messageData.reactions && Object.keys(messageData.reactions).length > 0) {
            reactionsHtml = `<div class="message-reactions">${Object.values(messageData.reactions).join('')}</div>`;
        }
        let existingReactions = messageElement.querySelector('.message-reactions');
        if (existingReactions) {
            existingReactions.outerHTML = reactionsHtml;
        } else if (reactionsHtml) {
            messageElement.querySelector('.message-content').insertAdjacentHTML('beforeend', reactionsHtml);
        }
    }
}

async function sendMessage() {
    const messageInput = document.getElementById('messageInput');
    const text = messageInput.value.trim();

    if (!text || !currentChat) return;

    try {
        const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
        const docId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;

        const userDoc = await db.collection('users').doc(currentUser.uid).get();
        const userData = userDoc.data();

        const messagePayload = {
            type: 'text',
            text: text,
            senderId: currentUser.uid,
            senderName: userData.name,
            senderPhotoURL: userData.photoURL,
            timestamp: firebase.firestore.FieldValue.serverTimestamp(),
            read: false,
            readAt: null,
            reactions: {}
        };

        if (settings.ephemeralMessages) {
            messagePayload.disappearAfter = 60; // 60 minutes for disappearing messages
        }

        if (currentChatType === 'contact') {
            messagePayload.recipientId = currentChat.uid;
        } else { // Group chat
            messagePayload.groupId = currentChat.groupId;
        }

        await db.collection(chatCollection).doc(docId).collection('messages').add(messagePayload);

        await db.collection(chatCollection).doc(docId).set({
            lastMessage: text,
            lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
            lastMessageSender: currentUser.uid
        }, { merge: true });

        messageInput.value = '';
        messageInput.style.height = 'auto';

        if (currentChatType === 'contact' && currentChat.autoReply?.enabled) {
            setTimeout(async () => {
                await db.collection('chats').doc(docId).collection('messages').add({
                    type: 'text',
                    text: currentChat.autoReply.message,
                    senderId: currentChat.uid,
                    senderName: currentChat.name,
                    senderPhotoURL: currentChat.photoURL,
                    recipientId: currentUser.uid,
                    timestamp: firebase.firestore.FieldValue.serverTimestamp(),
                    read: false,
                    readAt: null
                });
            }, 1000);
        }

    } catch (error) {
        console.error('Error sending message:', error);
        showToast('Failed to send message', 'error');
    }
}

function handleEnter(event) {
    if (event.key === 'Enter' && !event.shiftKey && settings.enterSend) {
        event.preventDefault();
        sendMessage();
    }
}

let typingTimeout;
async function handleTyping() {
    if (!currentChat || !settings.typing) return;

    const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
    const docId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;

    await db.collection(chatCollection).doc(docId).set({
        [`typing_${currentUser.uid}`]: true
    }, { merge: true });

    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(async () => {
        await db.collection(chatCollection).doc(docId).set({
            [`typing_${currentUser.uid}`]: false
        }, { merge: true });
    }, 3000);
}

async function deleteMessage(messageId) {
    if (!currentChat || !confirm('Delete this message?')) return;

    try {
        const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
        const docId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;

        await db.collection(chatCollection).doc(docId).collection('messages').doc(messageId).delete();

        showToast('Message deleted', 'success');
    } catch (error) {
        console.error('Error deleting message:', error);
        showToast('Failed to delete message', 'error');
    }
}

async function editMessage(messageId, currentText) {
    if (!currentChat) return;
    const newText = prompt('Edit your message:', currentText);
    if (newText === null || newText.trim() === currentText.trim()) return;

    try {
        const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
        const docId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;

        await db.collection(chatCollection).doc(docId).collection('messages').doc(messageId).update({
            text: newText.trim(),
            edited: true,
            editedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        showToast('Message edited', 'success');
    } catch (error) {
        console.error('Error editing message:', error);
        showToast('Failed to edit message', 'error');
    }
}

function copyMessage(messageId) {
    const messageElement = document.querySelector(`[data-message-id="${messageId}"]`);
    const text = messageElement?.querySelector('.message-text')?.textContent;

    if (text) {
        navigator.clipboard.writeText(text).then(() => {
            showToast('Message copied', 'success');
        }).catch(() => {
            showToast('Failed to copy message', 'error');
        });
    }
}

function replyToMessage(messageId) {
    showToast('Reply feature coming soon!', 'info');
}

async function openReactionPicker(messageId) {
    const reaction = prompt('Enter emoji reaction (e.g., 👍, ❤️):');
    if (!reaction) return;

    try {
        const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
        const docId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;
        const messageRef = db.collection(chatCollection).doc(docId).collection('messages').doc(messageId);

        await messageRef.update({
            [`reactions.${currentUser.uid}`]: reaction
        });
        showToast('Reaction added', 'success');
    } catch (error) {
        console.error('Error adding reaction:', error);
        showToast('Failed to add reaction', 'error');
    }
}

async function forwardMessagePrompt(messageId) {
    if (!currentChat) return;

    const targetId = prompt('Enter recipient email or group ID to forward:');
    if (!targetId) return;

    try {
        const currentChatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
        const currentDocId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;
        const messageDoc = await db.collection(currentChatCollection).doc(currentDocId).collection('messages').doc(messageId).get();

        if (!messageDoc.exists) {
            showToast('Original message not found', 'error');
            return;
        }

        const messageData = messageDoc.data();

        let targetUserDoc = await db.collection('users').where('email', '==', targetId).get();
        let targetGroupDoc = await db.collection('groups').doc(targetId).get();

        let targetChatId;
        let targetChatType;
        let targetRecipientId;

        if (!targetUserDoc.empty) {
            const targetUserData = targetUserDoc.docs[0].data();
            targetChatId = [currentUser.uid, targetUserData.uid].sort().join('_');
            targetChatType = 'contact';
            targetRecipientId = targetUserData.uid;
        } else if (targetGroupDoc.exists) {
            targetChatId = targetGroupDoc.id;
            targetChatType = 'group';
            targetRecipientId = null;
        } else {
            showToast('Recipient not found (email or group ID)', 'error');
            return;
        }

        const targetCollection = targetChatType === 'contact' ? 'chats' : 'group_chats';

        const userDoc = await db.collection('users').doc(currentUser.uid).get();
        const userData = userDoc.data();

        const forwardedMessagePayload = {
            type: messageData.type,
            text: messageData.text,
            url: messageData.url || null,
            fileName: messageData.fileName || null,
            fileSize: messageData.fileSize || null,
            senderId: currentUser.uid,
            senderName: userData.name,
            senderPhotoURL: userData.photoURL,
            timestamp: firebase.firestore.FieldValue.serverTimestamp(),
            forwarded: true,
            originalSender: messageData.senderName,
            read: false,
            readAt: null,
            reactions: {}
        };

        if (targetChatType === 'contact') {
            forwardedMessagePayload.recipientId = targetRecipientId;
        } else {
            forwardedMessagePayload.groupId = targetChatId;
        }

        await db.collection(targetCollection).doc(targetChatId).collection('messages').add(forwardedMessagePayload);

        await db.collection(targetCollection).doc(targetChatId).set({
            lastMessage: `Forwarded: ${messageData.text || messageData.type}`,
            lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
            lastMessageSender: currentUser.uid
        }, { merge: true });

        showToast('Message forwarded', 'success');
    } catch (error) {
        console.error('Error forwarding message:', error);
        showToast('Failed to forward message', 'error');
    }
}

async function starMessage(messageId) {
    if (!currentChat) return;

    try {
        const userDoc = await db.collection('users').doc(currentUser.uid).get();
        const starred = userDoc.data()?.starredMessages || [];

        if (!starred.includes(messageId)) {
            await db.collection('users').doc(currentUser.uid).update({
                starredMessages: firebase.firestore.FieldValue.arrayUnion(messageId)
            });
            showToast('Message starred', 'success');
        } else {
            await db.collection('users').doc(currentUser.uid).update({
                starredMessages: firebase.firestore.FieldValue.arrayRemove(messageId)
            });
            showToast('Message unstarred', 'success');
        }
    } catch (error) {
        console.error('Error starring message:', error);
        showToast('Failed to star message', 'error');
    }
}

function initiateCall(type) {
    showToast(`${type === 'audio' ? 'Audio' : 'Video'} call feature coming soon!`, 'info');
}

function openChatInfo() {
    if (!currentChat) return;

    if (currentChatType === 'contact') {
        alert(`Name: ${currentChat.name}\nEmail: ${currentChat.email}\nStatus: ${currentChat.status}`);
    } else if (currentChatType === 'group') {
        alert(`Group Name: ${currentChat.name}\nMembers: ${currentChat.members?.length || 0}\nAdmins: ${currentChat.admin?.length || 0}`);
    }
}

// ============================================
// PROFILE FUNCTIONS
// ============================================
function openProfileModal() {
    db.collection('users').doc(currentUser.uid).get().then(doc => {
        if (doc.exists) {
            const userData = doc.data();
            document.getElementById('profileName').value = userData.name || '';
            document.getElementById('profileStatus').value = userData.status || '';

            const preview = document.getElementById('profilePreview');
            const localPhotoURL = localStorage.getItem(`profilePhoto_${currentUser.uid}`);
            if (localPhotoURL) {
                preview.style.backgroundImage = `url('${localPhotoURL}')`;
                preview.style.backgroundSize = 'cover';
                preview.style.backgroundPosition = 'center';
                preview.innerHTML = '';
            } else if (userData.photoURL) {
                preview.style.backgroundImage = `url('${userData.photoURL}')`;
                preview.style.backgroundSize = 'cover';
                preview.style.backgroundPosition = 'center';
                preview.innerHTML = '';
            } else {
                preview.innerHTML = '<i class="fas fa-user"></i>';
                preview.style.backgroundImage = 'none';
            }
            preview.removeAttribute('data-new-photo');
        }
    });
    document.getElementById('profileModal').classList.add('active');
}

async function handleProfilePicture(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
        showToast('Please select an image file', 'error');
        return;
    }

    if (file.size > 5 * 1024 * 1024) { // 5MB limit
        showToast('Image size must be less than 5MB', 'error');
        return;
    }

    try {
        const reader = new FileReader();
        reader.onload = (e) => {
            const photoURL = e.target.result;
            const preview = document.getElementById('profilePreview');
            preview.style.backgroundImage = `url('${photoURL}')`;
            preview.style.backgroundSize = 'cover';
            preview.style.backgroundPosition = 'center';
            preview.innerHTML = '';
            preview.setAttribute('data-new-photo', photoURL);

            showToast('Photo uploaded! Click Save to apply', 'success');
        };
        reader.readAsDataURL(file);

    } catch (error) {
        console.error('Error processing photo:', error);
        showToast('Failed to process photo', 'error');
    }
}

async function saveProfile() {
    try {
        const name = document.getElementById('profileName').value.trim();
        const status = document.getElementById('profileStatus').value.trim();
        const preview = document.getElementById('profilePreview');
        const newPhoto = preview.getAttribute('data-new-photo');

        const updates = {};
        if (name) updates.name = name;
        if (status) updates.status = status;
        if (newPhoto) {
            localStorage.setItem(`profilePhoto_${currentUser.uid}`, newPhoto);
            // Optionally, upload to Firebase Storage for cross-device sync
            // const storageRef = storage.ref(`profile_pictures/${currentUser.uid}`);
            // const uploadTask = await storageRef.putString(newPhoto, 'data_url');
            // const downloadURL = await uploadTask.ref.getDownloadURL();
            // updates.photoURL = downloadURL;
        }

        await db.collection('users').doc(currentUser.uid).update(updates);

        closeModal('profileModal');
        await loadUserData();
        showToast('Profile updated successfully', 'success');
    } catch (error) {
        console.error('Error saving profile:', error);
        showToast('Failed to update profile', 'error');
    }
}

// ============================================
// EMOJI FUNCTIONS
// ============================================
// ============================================
// EMOJI FUNCTIONS (FIXED)
// ============================================
const emojiCategories = {
    'Faces & Smileys': ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😙',
        '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐', '😑', '😶', '😏', '😒', '🙄', '😬', '🤥',
        '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🤧', '🥵', '🥶', '🥴', '😵', '🤯', '🤠', '🥳', '😎', '🤓',
        '🧐', '😕', '😟', '🙁', '☹️', '😮', '😯', '😲', '😳', '🥺', '😦', '😧', '😨', '😰', '😥', '😢', '😭', '😱', '😖', '😣',
        '😞', '😓', '😩', '😫', '🥱', '😤', '😡', '😠', '🤬', '😈', '👿', '💀', '☠️', '💩', '🤡', '👹', '👺', '👻', '👽', '👾',
        '🤖', '😺', '😸', '😹', '😻', '😼', '😽', '🙀', '😿', '😾', '❤️', '🧡', '💛', '💚', '💙', '💜', '🤎', '🖤', '🤍', '💔',
        '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '☮️', '✝️', '☪️', '🕉️', '☸️', '✡️', '🔯', '🕎', '☯️', '☦️', '🛐',
        '⛎', '♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓', '🆔', '⚛️', '🉑', '☢️', '☣️', '📴', '📳', '🈶',
        '🈚', '🈸', '🈺', '🈷️', '✴️', '🆚', '💮', '🉐', '㊙️', '㊗️', '🈴', '🈵', '🈹', '🈲', '🅰️', '🅱️', '🆎', '🆑', '🅾️', '🆘',
        '❌', '⭕', '🛑', '⛔', '📛', '🚫', '💯', '💢', '♨️', '🚷', '🚯', '🚳', '🚱', '🔞', '📵', '🚭', '❗', '❕', '❓', '❔',
        '🍏', '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🫐', '🍈', '🍒', '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🍆', '🥑',
        '🥦', '🥬', '🥒', '🌶️', '🫑', '🌽', '🥕', '🫒', '🧄', '🧅', '🥔', '🍠', '🥐', '🥯', '🍞', '🥖', '🥨', '🧀', '🥚', '🍳',
        '🧈', '🥞', '🧇', '🥓', '🥩', '🍗', '🍖', '🦴', '🌭', '🍔', '🍟', '🍕', '🥪', '🥙', '🧆', '🌮', '🌯', '🫔', '🥗', '🥘',
        '🫕', '🍝', '🍜', '🍲', '🍛', '🍣', '🍱', '🥟', '🦪', '🍤', '🍙', '🍚', '🍘', '🍥', '🥮', '🍢', '🍡', '🍧', '🍨', '🍦',
        '🥧', '🧁', '🍰', '🎂', '🍮', '🍭', '🍬', '🍫', '🍿', '🧋', '🧃', '🥤', '🧉', '🍼', '☕', '🍵', '🫖', '🍶', '🍺', '🍻',
        '🥂', '🍷', '🫗', '🥃', '🍸', '🍹', '🧊', '🥄', '🍴', '🍽️', '🥣', '🥡', '🥢', '🧂', '⚽', '🏀', '🏈', '⚾', '🥎', '🏐',
        '🏉', '🎾', '🥏', '🎱', '🪀', '🏓', '🏸', '🏒', '🏑', '🥍', '🏏', '🪃', '🥅', '⛳', '🪁', '🏹', '🎯', '🥊', '🥋', '🎽',
        '🛹', '🛷', '⛸️', '🥌', '🛼', '🪂', '🏆', '🥇', '🥈', '🥉', '🏅', '🎖️', '🏵️', '🎗️', '🎫', '🎟️', '🎪', '🤹', '🧘', '🏋️',
        '🤼', '🤸', '⛹️', '🤾', '🏌️', '🏇', '🧎', '🧍', '🚶', '🏃', '🧑‍🦯', '🧑‍🦼', '🧑‍🦽', '🧑‍🤝‍🧑', '👭', '👬', '👫', '👩‍❤️‍👨', '👩‍❤️‍👩', '👨‍❤️‍👨',
        '💃', '🕺', '🕴️', '👯', '🧖', '🛀', '🛌', '🧗', '🏄', '🏊', '🤽', '🚣', '🧜', '🧚', '🧞', '🧛', '🧟', '🧌', '🦸', '🦹', '🧙'
    ],
    'Hearts & Symbols': ['❤️', '🧡', '💛', '💚', '💙', '💜', '🤎', '🖤', '🤍', '💔',
        '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '☮️', '✝️', '☪️', '🕉️', '☸️', '✡️', '🔯', '🕎', '☯️', '☦️', '🛐',
        '⛎', '♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓', '🆔', '⚛️', '🉑', '☢️', '☣️', '📴', '📳', '🈶',
        '🈚', '🈸', '🈺', '🈷️', '✴️', '🆚', '💮', '🉐', '㊙️', '㊗️', '🈴', '🈵', '🈹', '🈲', '🅰️', '🅱️', '🆎', '🆑', '🅾️', '🆘',
        '❌', '⭕', '🛑', '⛔', '📛', '🚫', '💯', '💢', '♨️', '🚷', '🚯', '🚳', '🚱', '🔞', '📵', '🚭', '❗', '❕', '❓', '❔'
    ]
};

function initializeEmojiPicker() {
    // If an emoji-picker web component is present, attach its listener and skip building the grid
    const webEmoji = document.querySelector('emoji-picker#emojiPicker');
    if (webEmoji) {
        if (!webEmoji.__emojiListenerAttached) {
            webEmoji.addEventListener('emoji-click', (e) => {
                const emoji = (e && e.detail && (e.detail.unicode || e.detail)) || '';
                if (emoji) insertEmoji(emoji);
            });
            webEmoji.__emojiListenerAttached = true;
        }
        return;
    }

    const emojiGrid = document.getElementById('emojiGrid');
    if (!emojiGrid) return;

    emojiGrid.innerHTML = '';

    for (const category in emojiCategories) {
        const categoryHeader = document.createElement('h4');
        categoryHeader.textContent = category;
        categoryHeader.className = 'emoji-category-header';
        emojiGrid.appendChild(categoryHeader);

        const categoryDiv = document.createElement('div');
        categoryDiv.className = 'emoji-category-grid';
        emojiCategories[category].forEach(emoji => {
            const emojiSpan = document.createElement('span');
            emojiSpan.className = 'emoji-item';
            emojiSpan.textContent = emoji;
            emojiSpan.onclick = () => insertEmoji(emoji);
            categoryDiv.appendChild(emojiSpan);
        });
        emojiGrid.appendChild(categoryDiv);
    }
}

function toggleEmojiPicker() {
    const emojiPicker = document.getElementById('emojiPicker');
    if (!emojiPicker) return;

    if (emojiPicker.tagName && emojiPicker.tagName.toLowerCase() === 'emoji-picker') {
        // Toggle visibility for the web component
        const isHidden = (emojiPicker.style.display === 'none' || getComputedStyle(emojiPicker).display === 'none');
        emojiPicker.style.display = isHidden ? 'block' : 'none';
    } else {
        emojiPicker.classList.toggle('active');
    }
}

function insertEmoji(emoji) {
    const input = document.getElementById('messageInput');
    if (input) {
        input.value += emoji;
        input.focus();
    }
}

// ... rest of the existing chat.js code remains the same ...

// ============================================
// FILE UPLOAD FUNCTIONS
// ============================================
function toggleAttachmentMenu() {
    document.getElementById('attachmentOptions').classList.toggle('active');
}

function selectFile(type) {
    // Use specific IDs for file inputs
    if (type === 'image') document.getElementById('imageInput').click();
    else if (type === 'video') document.getElementById('videoInput').click();
    else if (type === 'audio') document.getElementById('audioFileInput').click(); // Changed ID
    else if (type === 'document') document.getElementById('documentInput').click();
    toggleAttachmentMenu();
}

async function handleFileUpload(event, type) {
    const file = event.target.files[0];
    if (!file || !currentChat) return;

    if (type !== 'document' && !file.type.startsWith(`${type}/`)) {
        showToast(`Please select a valid ${type} file`, 'error');
        return;
    }

    try {
        const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
        const docId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;

        const storageRef = storage.ref(`${chatCollection}/${docId}/${type}s/${Date.now()}_${file.name}`);
        const uploadTask = await storageRef.put(file);
        const fileURL = await uploadTask.ref.getDownloadURL();

        const userDoc = await db.collection('users').doc(currentUser.uid).get();
        const userData = userDoc.data();

        const messagePayload = {
            type: type,
            url: fileURL,
            fileName: file.name,
            fileSize: file.size,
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
            lastMessage: `Sent a ${type}`,
            lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
            lastMessageSender: currentUser.uid
        }, { merge: true });

        showToast(`${type} sent successfully!`, 'success');
    } catch (error) {
        console.error(`Error sending ${type}:`, error);
        showToast(`Failed to send ${type}`, 'error');
    }
}

function sendLocation() {
    showToast('Location sharing feature coming soon!', 'info');
}

function sendContact() {
    showToast('Contact sharing feature coming soon!', 'info');
}

function createPoll() {
    showToast('Poll feature coming soon!', 'info');
}

function sendGIF() {
    showToast('GIF feature coming soon!', 'info');
}

function sendSticker() {
    showToast('Sticker feature coming soon!', 'info');
}

// ============================================
// VOICE RECORDING FUNCTIONS (FIXED)
// ============================================
async function startVoiceRecording() {
    if (!currentChat) {
        showToast('Please select a chat to send a voice message.', 'error');
        return;
    }
    try {
        audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(audioStream);
        let audioChunks = [];

        mediaRecorder.ondataavailable = event => {
            audioChunks.push(event.data);
        };

        mediaRecorder.onstop = async () => {
            const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
            audioChunks = [];

            if (!currentChat) {
                showToast('No active chat to send voice message', 'error');
                return;
            }

            try {
                const chatCollection = currentChatType === 'contact' ? 'chats' : 'group_chats';
                const docId = currentChatType === 'contact' ? [currentUser.uid, currentChat.uid].sort().join('_') : currentChat.groupId;

                const storageRef = storage.ref(`${chatCollection}/${docId}/audios/${Date.now()}.webm`);
                const uploadTask = await storageRef.put(audioBlob);
                const audioURL = await uploadTask.ref.getDownloadURL();

                const userDoc = await db.collection('users').doc(currentUser.uid).get();
                const userData = userDoc.data();

                const messagePayload = {
                    type: 'audio',
                    url: audioURL,
                    fileName: `Voice Message (${new Date().toLocaleTimeString()}).webm`,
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
                    lastMessage: `Sent a voice message`,
                    lastMessageTime: firebase.firestore.FieldValue.serverTimestamp(),
                    lastMessageSender: currentUser.uid
                }, { merge: true });

                showToast('Voice message sent!', 'success');
            } catch (error) {
                console.error('Error sending voice message:', error);
                showToast('Failed to send voice message', 'error');
            } finally {
                // Stop all tracks in the stream
                if (audioStream) {
                    audioStream.getTracks().forEach(track => track.stop());
                    audioStream = null;
                }
            }
        };

        mediaRecorder.start();
        recordingTime = 0;

        document.getElementById('voiceRecording').classList.add('active');
        document.getElementById('messageInput').classList.add('hidden'); // Hide textarea
        document.getElementById('voiceBtn').classList.add('hidden'); // Hide mic button

        recordingInterval = setInterval(() => {
            recordingTime++;
            const minutes = Math.floor(recordingTime / 60);
            const seconds = recordingTime % 60;
            document.getElementById('recordingTime').textContent =
                `${minutes}:${seconds.toString().padStart(2, '0')}`;
        }, 1000);

        showToast('Recording started', 'info');
    } catch (error) {
        console.error('Error starting recording:', error);
        showToast('Failed to start recording. Please check microphone permissions.', 'error');
    }
}

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
        clearInterval(recordingInterval);

        document.getElementById('voiceRecording').classList.remove('active');
        document.getElementById('messageInput').classList.remove('hidden'); // Show textarea
        document.getElementById('voiceBtn').classList.remove('hidden'); // Show mic button

        // Stop all tracks in the stream if not already stopped by onstop
        if (audioStream) {
            audioStream.getTracks().forEach(track => track.stop());
            audioStream = null;
        }
    }
}
