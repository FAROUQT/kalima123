// ============================================
// INITIALIZATION
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    initializeThemeGrid();
    initializeEmojiPicker();
    setupAutoResizeTextarea();
    requestNotificationPermission();
    closeModalsOnOutsideClick();
    applyFontSize(settings.fontSize);
    if (settings.compactMode) document.body.classList.add('compact-mode');

    const togglePassword = document.getElementById("togglePassword");
    if (togglePassword) {
        togglePassword.addEventListener("click", (e) => {
            e.preventDefault();
            const passwordInput = document.getElementById("signupPassword");
            if (passwordInput) {
                const passwordType = passwordInput.getAttribute("type") === "password" ? "text" : "password";
                passwordInput.setAttribute("type", passwordType);
                togglePassword.classList.toggle("fa-eye", passwordType === "password");
                togglePassword.classList.toggle("fa-eye-slash", passwordType === "text");
            }
        });
    }

    const PasswordToggle = document.getElementById("Password-toggle");
    if (PasswordToggle) {
        PasswordToggle.addEventListener("click", (e) => {
            e.preventDefault();
            const passwordInput = document.getElementById("loginPassword");
            if (passwordInput) {
                const passwordType = passwordInput.getAttribute("type") === "password" ? "text" : "password";
                passwordInput.setAttribute("type", passwordType);
                PasswordToggle.classList.toggle("fa-eye", passwordType === "password");
                PasswordToggle.classList.toggle("fa-eye-slash", passwordType === "text");
            }
        });
    }

    const savedTheme = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('data-theme', savedTheme);
    const themeIcon = document.getElementById('themeIcon');
    if (themeIcon) {
        themeIcon.className = savedTheme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
    }
});

auth.onAuthStateChanged(async (user) => {
    if (user) {
        currentUser = user;
        await loadUserData();
        showMainApp();
        loadContactsAndGroups();
        applyAutoNightMode();
    } else {
        showAuthScreen();
    }
});

// ============================================
// LANGUAGE FUNCTIONS
// ============================================
function switchLanguage(lang) {
    currentLanguage = 'en';
    document.body.classList.remove('rtl');
    document.documentElement.setAttribute('dir', 'ltr');

    document.querySelectorAll('.lang-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    document.querySelector('.lang-btn').classList.add('active');

    const t = translations['en'];
    Object.keys(t).forEach(key => {
        const element = document.getElementById(key);
        if (element) {
            if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') {
                element.placeholder = t[key];
            } else {
                const icon = element.querySelector('i');
                if (icon) {
                    const iconHTML = icon.outerHTML;
                    element.innerHTML = iconHTML + ' ' + t[key];
                } else {
                    element.textContent = t[key];
                }
            }
        }
    });
}

// ============================================
// AUTHENTICATION FUNCTIONS
// ============================================
function toggleAuthMode() {
    document.getElementById('loginForm').classList.toggle('hidden');
    document.getElementById('signupForm').classList.toggle('hidden');
}

async function handleAuth(mode) {
    try {
        if (mode === 'login') {
            const email = document.getElementById('loginEmail').value.trim();
            const password = document.getElementById('loginPassword').value;

            if (!email || !password) {
                showToast('Please fill all fields', 'error');
                return;
            }

            await auth.signInWithEmailAndPassword(email, password);

            await db.collection('users').doc(currentUser.uid).update({
                lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
                online: true
            });

        } else if (mode === 'signup') {
            const name = document.getElementById('signupName').value.trim();
            const email = document.getElementById('signupEmail').value.trim();
            const password = document.getElementById('signupPassword').value;

            if (!email || !password) {
                showToast('Please fill all required fields', 'error');
                return;
            }

            if (password.length < 6) {
                showToast('Password must be at least 6 characters', 'error');
                return;
            }

            // معرف المستخدم الخاص بفريق الدعم الفني (يجب استبداله بالمعرف الفعلي)
            const supportTeamUid = 'KALIMA_SUPPORT_UID'; // <-- استبدل هذا بالمعرف الحقيقي لفريق الدعم

            const userCredential = await auth.createUserWithEmailAndPassword(email, password);

            await db.collection('users').doc(userCredential.user.uid).set({
                uid: userCredential.user.uid,
                name: name || email.split('@')[0],
                email: email,
                photoURL: '',
                status: 'Hey there! I\'m using Kalima',
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
                online: true,
                contacts: [supportTeamUid], // إضافة فريق الدعم كجهة اتصال افتراضية
                groups: [],
                archivedChats: [],
                mutedChats: {},
                blockedUsers: [],
                pinnedChats: [],
                starredMessages: [],
                autoReply: { enabled: false, message: '' },
                quickReplies: [],
                customStatuses: [],
                autoNightMode: { enabled: false, startTime: '20:00', endTime: '07:00' },
                messageReminders: [],
                proxySettings: { enabled: false, host: '', port: '' },
                developerTools: false,
                messageTranslation: false,
                groupPolls: false,
                groupBroadcast: false,
                groupAdminControls: false,
                groupJoinRequests: false,
                groupMemberRoles: false,
                groupInviteLinks: false,
                groupMuteMembers: false,
                groupMessageHistory: false,
                groupPinnedMessages: false,
                groupWelcomeMessage: false,
                groupScheduledMessages: false,
                groupVoiceChat: false,
                groupVideoChat: false,
                groupFileSharing: false,
                groupLocationSharing: false,
                groupContactSharing: false,
                groupStickerPacks: false,
                groupGIFs: false,
                groupReactions: false,
                groupMentions: false,
                groupSearch: false,
                groupArchiving: false,
                groupMuting: false,
                groupBlocking: false,
                groupExport: false,
                groupPinning: false,
                groupClearHistory: false,
                groupStarMessage: false,
                groupSearchMessages: false,
                groupScheduleMessage: false,
                groupAutoReply: false,
                groupMessageBackup: false,
                groupMessageTranslation: false,
                groupDisappearingMessages: false,
                groupE2EEncryption: false,
                groupAppLock: false,
                groupHideLastSeen: false,
                groupCustomNotificationSound: false,
                groupCompactMode: false,
                groupChangeFontSize: false,
                groupMultiDeviceSync: false,
                groupChatbotIntegration: false,
                groupSmartReply: false,
                groupEditMessage: false,
                groupDeleteMessage: false,
                groupCopyMessage: false,
                groupReplyToMessage: false,
                groupForwardMessage: false,
                groupStarMessage: false,
                groupInitiateCall: false,
                groupOpenChatInfo: false,
                groupDeleteContactOrLeaveGroup: false,
                groupOpenAddContactModal: false,
                groupOpenCreateGroupModal: false,
                groupOpenProfileModal: false,
                groupToggleSettings: false,
                groupToggleTheme: false,
                groupLogout: false,
                groupSwitchLanguage: false,
                groupHandleAuth: false,
                groupHandleGoogleAuth: false,
                groupLoadUserData: false,
                groupShowAuthScreen: false,
                groupShowMainApp: false,
                groupLoadContactsAndGroups: false,
                groupRenderChatItem: false,
                groupListenToContacts: false,
                groupListenToGroups: false,
                groupSearchContacts: false,
                groupAddContact: false,
                groupOpenCreateGroupModal: false,
                groupCreateGroup: false,
                groupOpenChat: false,
                groupApplyChatWallpaper: false,
                groupLoadMessages: false,
                groupRenderMessage: false,
                groupUpdateMessageInView: false,
                groupSendMessage: false,
                groupHandleEnter: false,
                groupHandleTyping: false,
                groupDeleteMessage: false,
                groupEditMessage: false,
                groupCopyMessage: false,
                groupReplyToMessage: false,
                groupOpenReactionPicker: false,
                groupForwardMessage: false,
                groupStarMessage: false,
                groupInitiateCall: false,
                groupOpenChatInfo: false,
                groupOpenProfileModal: false,
                groupHandleProfilePicture: false,
                groupSaveProfile: false,
                groupToggleSettings: false,
                groupToggleSetting: false,
                groupInitializeThemeGrid: false,
                groupChangeTheme: false,
                groupToggleTheme: false,
                groupLoadSettings: false,
                groupApplyFontSize: false,
                groupChangeFontSize: false,
                groupSetCustomNotificationSound: false,
                groupOpenWallpaperPicker: false,
                groupHandleWallpaperUpload: false,
                groupSetMessageBubbleStyle: false,
                groupInitializeEmojiPicker: false,
                groupToggleEmojiPicker: false,
                groupInsertEmoji: false,
                groupToggleAttachmentMenu: false,
                groupSelectFile: false,
                groupHandleFileUpload: false,
                groupSendLocation: false,
                groupSendContact: false,
                groupCreatePoll: false,
                groupSendGIF: false,
                groupSendSticker: false,
                groupStartVoiceRecording: false,
                groupStopRecording: false,
                groupCloseModal: false,
                groupCloseModalsOnOutsideClick: false,
                groupShowToast: false,
                groupEscapeHtml: false,
                groupSetupAutoResizeTextarea: false,
                groupRequestNotificationPermission: false,
                groupArchiveChat: false,
                groupMuteChat: false,
                groupBlockUser: false,
                groupExportChat: false,
                groupPinChat: false,
                groupClearChatHistory: false,
                groupSearchMessagesInChat: false,
                groupScheduleMessage: false,
                groupSetAutoReply: false,
                groupBackupMessages: false,
                groupTranslateMessage: false,
                groupEnableDisappearingMessages: false,
                groupEnableE2EEncryption: false,
                groupSetAppLock: false,
                groupSyncAcrossDevices: false,
                groupCreateChatBot: false,
                groupEnableSmartReply: false,
                groupEditMessage: false,
                groupScreenshotProtection: false,
                groupTwoFA: false,
                groupMessageBubbleStyle: false,
                groupManageQuickReplies: false,
                groupViewScheduledMessages: false,
                groupSendQuickReply: false,
                groupSendSecretMessage: false,
                groupOpenCustomThemeEditor: false,
                groupOpenDataUsageSettings: false,
                groupExportAllData: false,
                groupImportChatHistory: false,
                groupOpenGroupManagement: false,
                groupOpenBroadcastLists: false,
                groupManageCustomStatuses: false,
                groupSetMessageReminder: false,
                groupOpenProxySettings: false,
                groupOpenDeveloperTools: false,
                groupSendFeedback: false,
                groupOpenAboutModal: false
            });

            // إضافة المستخدم الحالي إلى قائمة جهات اتصال فريق الدعم
            const supportUserRef = db.collection('users').doc(supportTeamUid);
            if ((await supportUserRef.get()).exists) {
                await supportUserRef.update({
                    contacts: firebase.firestore.FieldValue.arrayUnion(userCredential.user.uid)
                });
            }
        }

        showToast('Welcome to Kalima!', 'success');
    } catch (error) {
        showToast(error.message, 'error');
    }
}

async function handleGoogleAuth() {
    try {
        const provider = new firebase.auth.GoogleAuthProvider();
        const result = await auth.signInWithPopup(provider);

        const userDoc = await db.collection('users').doc(result.user.uid).get();
        // معرف المستخدم الخاص بفريق الدعم الفني (يجب استبداله بالمعرف الفعلي)
        const supportTeamUid = 'KALIMA_SUPPORT_UID'; // <-- استبدل هذا بالمعرف الحقيقي لفريق الدعم

        if (!userDoc.exists) {
            await db.collection('users').doc(result.user.uid).set({
                uid: result.user.uid,
                name: result.user.displayName,
                email: result.user.email,
                photoURL: result.user.photoURL,
                status: 'Hey there! I\'m using Kalima',
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
                online: true,
                contacts: [supportTeamUid], // إضافة فريق الدعم كجهة اتصال افتراضية
                groups: [],
                archivedChats: [],
                mutedChats: {},
                blockedUsers: [],
                pinnedChats: [],
                starredMessages: [],
                autoReply: { enabled: false, message: '' },
                quickReplies: [],
                customStatuses: [],
                autoNightMode: { enabled: false, startTime: '20:00', endTime: '07:00' },
                messageReminders: [],
                proxySettings: { enabled: false, host: '', port: '' },
                developerTools: false,
                messageTranslation: false,
                groupPolls: false,
                groupBroadcast: false,
                groupAdminControls: false,
                groupJoinRequests: false,
                groupMemberRoles: false,
                groupInviteLinks: false,
                groupMuteMembers: false,
                groupMessageHistory: false,
                groupPinnedMessages: false,
                groupWelcomeMessage: false,
                groupScheduledMessages: false,
                groupVoiceChat: false,
                groupVideoChat: false,
                groupFileSharing: false,
                groupLocationSharing: false,
                groupContactSharing: false,
                groupStickerPacks: false,
                groupGIFs: false,
                groupReactions: false,
                groupMentions: false,
                groupSearch: false,
                groupArchiving: false,
                groupMuting: false,
                groupBlocking: false,
                groupExport: false,
                groupPinning: false,
                groupClearHistory: false,
                groupStarMessage: false,
                groupSearchMessages: false,
                groupScheduleMessage: false,
                groupAutoReply: false,
                groupMessageBackup: false,
                groupMessageTranslation: false,
                groupDisappearingMessages: false,
                groupE2EEncryption: false,
                groupAppLock: false,
                groupHideLastSeen: false,
                groupCustomNotificationSound: false,
                groupCompactMode: false,
                groupChangeFontSize: false,
                groupMultiDeviceSync: false,
                groupChatbotIntegration: false,
                groupSmartReply: false,
                groupEditMessage: false,
                groupDeleteMessage: false,
                groupCopyMessage: false,
                groupReplyToMessage: false,
                groupForwardMessage: false,
                groupStarMessage: false,
                groupInitiateCall: false,
                groupOpenChatInfo: false,
                groupDeleteContactOrLeaveGroup: false,
                groupOpenAddContactModal: false,
                groupOpenCreateGroupModal: false,
                groupCreateGroup: false,
                groupOpenChat: false,
                groupApplyChatWallpaper: false,
                groupLoadMessages: false,
                groupRenderMessage: false,
                groupUpdateMessageInView: false,
                groupSendMessage: false,
                groupHandleEnter: false,
                groupHandleTyping: false,
                groupDeleteMessage: false,
                groupEditMessage: false,
                groupCopyMessage: false,
                groupReplyToMessage: false,
                groupOpenReactionPicker: false,
                groupForwardMessage: false,
                groupStarMessage: false,
                groupInitiateCall: false,
                groupOpenChatInfo: false,
                groupOpenProfileModal: false,
                groupHandleProfilePicture: false,
                groupSaveProfile: false,
                groupToggleSettings: false,
                groupToggleSetting: false,
                groupInitializeThemeGrid: false,
                groupChangeTheme: false,
                groupToggleTheme: false,
                groupLoadSettings: false,
                groupApplyFontSize: false,
                groupChangeFontSize: false,
                groupSetCustomNotificationSound: false,
                groupOpenWallpaperPicker: false,
                groupHandleWallpaperUpload: false,
                groupSetMessageBubbleStyle: false,
                groupInitializeEmojiPicker: false,
                groupToggleEmojiPicker: false,
                groupInsertEmoji: false,
                groupToggleAttachmentMenu: false,
                groupSelectFile: false,
                groupHandleFileUpload: false,
                groupSendLocation: false,
                groupSendContact: false,
                groupCreatePoll: false,
                groupSendGIF: false,
                groupSendSticker: false,
                groupStartVoiceRecording: false,
                groupStopRecording: false,
                groupCloseModal: false,
                groupCloseModalsOnOutsideClick: false,
                groupShowToast: false,
                groupEscapeHtml: false,
                groupSetupAutoResizeTextarea: false,
                groupRequestNotificationPermission: false,
                groupArchiveChat: false,
                groupMuteChat: false,
                groupBlockUser: false,
                groupExportChat: false,
                groupPinChat: false,
                groupClearChatHistory: false,
                groupSearchMessagesInChat: false,
                groupScheduleMessage: false,
                groupSetAutoReply: false,
                groupBackupMessages: false,
                groupTranslateMessage: false,
                groupEnableDisappearingMessages: false,
                groupEnableE2EEncryption: false,
                groupSetAppLock: false,
                groupSyncAcrossDevices: false,
                groupCreateChatBot: false,
                groupEnableSmartReply: false,
                groupEditMessage: false,
                groupScreenshotProtection: false,
                groupTwoFA: false,
                groupMessageBubbleStyle: false,
                groupManageQuickReplies: false,
                groupViewScheduledMessages: false,
                groupSendQuickReply: false,
                groupSendSecretMessage: false,
                groupOpenCustomThemeEditor: false,
                groupOpenDataUsageSettings: false,
                groupExportAllData: false,
                groupImportChatHistory: false,
                groupOpenGroupManagement: false,
                groupOpenBroadcastLists: false,
                groupManageCustomStatuses: false,
                groupSetMessageReminder: false,
                groupOpenProxySettings: false,
                groupOpenDeveloperTools: false,
                groupSendFeedback: false,
                groupOpenAboutModal: false
            });

            // إضافة المستخدم الحالي إلى قائمة جهات اتصال فريق الدعم
            const supportUserRef = db.collection('users').doc(supportTeamUid);
            if ((await supportUserRef.get()).exists) {
                await supportUserRef.update({
                    contacts: firebase.firestore.FieldValue.arrayUnion(result.user.uid)
                });
            }
        } else {
            await db.collection('users').doc(result.user.uid).update({
                lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
                online: true
            });
        }

        showToast('Welcome to Kalima!', 'success');
    } catch (error) {
        showToast(error.message, 'error');
    }
}

async function logout() {
    try {
        if (currentUser) {
            await db.collection('users').doc(currentUser.uid).update({
                online: false,
                lastSeen: firebase.firestore.FieldValue.serverTimestamp()
            });
        }
        if (unsubscribeContacts) unsubscribeContacts();
        if (unsubscribeGroups) unsubscribeGroups();
        if (unsubscribeMessages) unsubscribeMessages();
        allContactsData.clear();
        allGroupsData.clear();
        clearTimeout(updateSidebarTimeout);

        await auth.signOut();
        showToast('Logged out successfully', 'success');
    } catch (error) {
        showToast(error.message, 'error');
    }
}

// ============================================
// USER DATA FUNCTIONS
// ============================================
async function loadUserData() {
    try {
        const userDoc = await db.collection('users').doc(currentUser.uid).get();
        if (userDoc.exists) {
            const userData = userDoc.data();
            const localPhotoURL = localStorage.getItem(`profilePhoto_${currentUser.uid}`);
            const avatarUrl = localPhotoURL || userData.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(userData.name)}&background=random&color=fff&size=128`;
            document.getElementById('headerAvatar').src = avatarUrl;

            await db.collection('users').doc(currentUser.uid).update({
                online: true,
                lastSeen: firebase.firestore.FieldValue.serverTimestamp()
            });
        }
    } catch (error) {
        console.error('Error loading user data:', error);
    }
}

function showAuthScreen() {
    document.getElementById('authScreen').classList.remove('hidden');
    document.getElementById('mainApp').classList.add('hidden');
}

function showMainApp() {
    document.getElementById('authScreen').classList.add('hidden');
    document.getElementById('mainApp').classList.remove('hidden');
}

// ============================================
// CONTACTS & GROUPS FUNCTIONS
// ============================================
function debounceRenderSidebar() {
    clearTimeout(updateSidebarTimeout);
    updateSidebarTimeout = setTimeout(() => {
        renderSidebarChats();
    }, 100);
}

async function renderSidebarChats() {
    const contactsList = document.getElementById('contactsList');
    contactsList.innerHTML = '';

    if (!currentUser) return;

    const userDoc = await db.collection('users').doc(currentUser.uid).get();
    const userData = userDoc.data();
    const pinnedChats = userData?.pinnedChats || [];
    const archivedChats = userData?.archivedChats || [];

    let allChats = [];

    for (const [uid, data] of allContactsData.entries()) {
        allChats.push({ type: 'contact', data: data });
    }

    for (const [groupId, data] of allGroupsData.entries()) {
        allChats.push({ type: 'group', data: data });
    }

    allChats.sort((a, b) => {
        const aId = a.type === 'contact' ? a.data.uid : a.data.groupId;
        const bId = b.type === 'contact' ? b.data.uid : b.data.groupId;

        const aPinned = pinnedChats.includes(aId);
        const bPinned = pinnedChats.includes(bId);

        if (aPinned && !bPinned) return -1;
        if (!aPinned && bPinned) return 1;

        const aName = a.type === 'contact' ? a.data.name : a.data.name;
        const bName = b.type === 'contact' ? b.data.name : b.data.name;
        return aName.localeCompare(bName);
    });

    if (allChats.length === 0) {
        contactsList.innerHTML = `
            <div style="padding: 40px 20px; text-align: center; color: var(--text-secondary);">
                <i class="fas fa-user-friends" style="font-size: 3em; opacity: 0.3; margin-bottom: 16px;"></i>
                <p>No contacts or groups yet. Add someone or create a group to start chatting!</p>
            </div>
        `;
        return;
    }

    for (const chat of allChats) {
        if (!archivedChats.includes(chat.type === 'contact' ? chat.data.uid : chat.data.groupId)) {
            renderChatItem(chat.data, chat.type);
        }
    }
}

async function loadContactsAndGroups() {
    listenToContacts();
    listenToGroups();
}

function listenToContacts() {
    if (unsubscribeContacts) unsubscribeContacts();

    unsubscribeContacts = db.collection('users').doc(currentUser.uid).onSnapshot(async (userDoc) => {
        if (userDoc.exists) {
            const userData = userDoc.data();
            const contactIds = userData?.contacts || [];

            const currentContactUids = new Set(contactIds);
            for (const uid of allContactsData.keys()) {
                if (!currentContactUids.has(uid)) {
                    allContactsData.delete(uid);
                }
            }

            for (const contactId of contactIds) {
                const contactDoc = await db.collection('users').doc(contactId).get();
                if (contactDoc.exists) {
                    allContactsData.set(contactId, contactDoc.data());
                } else {
                    allContactsData.delete(contactId);
                }
            }
            debounceRenderSidebar();
        }
    });
}

function listenToGroups() {
    if (unsubscribeGroups) unsubscribeGroups();

    unsubscribeGroups = db.collection('groups').where('members', 'array-contains', currentUser.uid)
        .onSnapshot(async (snapshot) => {
            const groupIds = [];
            snapshot.forEach(doc => {
                groupIds.push(doc.id);
                allGroupsData.set(doc.id, doc.data());
            });

            const currentGroupIds = new Set(groupIds);
            for (const groupId of allGroupsData.keys()) {
                if (!currentGroupIds.has(groupId)) {
                    allGroupsData.delete(groupId);
                }
            }
            debounceRenderSidebar();
        });
}

function renderChatItem(chatData, type) {
    const contactsList = document.getElementById('contactsList');
    const chatDiv = document.createElement('div');
    chatDiv.className = 'contact-item';
    chatDiv.setAttribute('data-id', type === 'contact' ? chatData.uid : chatData.groupId);
    chatDiv.setAttribute('data-type', type);
    chatDiv.onclick = () => openChat(chatData, type);

    const name = chatData.name;
    const localPhotoURL = localStorage.getItem(`profilePhoto_${chatData.uid || chatData.groupId}`);
    const avatarUrl = localPhotoURL || chatData.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random&color=fff&size=128`;
    const initials = name.charAt(0).toUpperCase();
    const statusOrMembers = type === 'contact' ? (chatData.online ? 'Online' : 'Offline') : `${chatData.members.length} members`;
    const lastMessage = chatData.lastMessage || (type === 'contact' ? chatData.status : 'No messages yet');

    chatDiv.innerHTML = `
        <div class="contact-avatar" style="${avatarUrl ? `background-image: url('${avatarUrl}'); background-size: cover; background-position: center;` : ''}">
            ${!avatarUrl ? initials : ''}
            ${type === 'contact' && chatData.online ? '<div class="online-indicator"></div>' : ''}
        </div>
        <div class="contact-info">
            <div class="contact-name">${escapeHtml(name)}</div>
            <div class="contact-last-msg">${escapeHtml(lastMessage)}</div>
        </div>
        <div class="contact-status">
            <span class="contact-time">${statusOrMembers}</span>
        </div>
    `;

    contactsList.appendChild(chatDiv);
}

function searchContacts() {
    const searchTerm = document.getElementById('searchContacts').value.toLowerCase();
    const chatItems = document.querySelectorAll('.contact-item');

    chatItems.forEach(item => {
        const name = item.querySelector('.contact-name').textContent.toLowerCase();
        item.style.display = name.includes(searchTerm) ? 'flex' : 'none';
    });
}

function openAddContactModal() {
    const modal = document.getElementById('addContactModal');
    if (modal) {
        modal.classList.add('active');
    } else {
        console.error("Developer Error: Modal with id 'addContactModal' not found.");
        showToast('Could not open the add contact window.', 'error');
    }
}

async function deleteContactOrLeaveGroup() {
    if (!currentChat) return;

    if (currentChatType === 'contact') {
        if (!confirm(`Remove ${currentChat.name} from contacts?`)) return;

        try {
            await db.collection('users').doc(currentUser.uid).update({
                contacts: firebase.firestore.FieldValue.arrayRemove(currentChat.uid)
            });

            await db.collection('users').doc(currentChat.uid).update({
                contacts: firebase.firestore.FieldValue.arrayRemove(currentUser.uid)
            });

            document.getElementById('emptyChat').classList.remove('hidden');
            document.getElementById('activeChat').classList.add('hidden');
            currentChat = null;
            currentChatType = null;

            showToast('Contact removed', 'success');
            debounceRenderSidebar();
        } catch (error) {
            console.error('Error deleting contact:', error);
            showToast('Failed to remove contact', 'error');
        }
    } else if (currentChatType === 'group') {
        if (!confirm(`Leave group "${currentChat.name}"?`)) return;

        try {
            await db.collection('groups').doc(currentChat.groupId).update({
                members: firebase.firestore.FieldValue.arrayRemove(currentUser.uid)
            });
            await db.collection('users').doc(currentUser.uid).update({
                groups: firebase.firestore.FieldValue.arrayRemove(currentChat.groupId)
            });

            document.getElementById('emptyChat').classList.remove('hidden');
            document.getElementById('activeChat').classList.add('hidden');
            currentChat = null;
            currentChatType = null;

            showToast('Left group', 'success');
            debounceRenderSidebar();
        } catch (error) {
            console.error('Error leaving group:', error);
            showToast('Failed to leave group', 'error');
        }
    }
}
