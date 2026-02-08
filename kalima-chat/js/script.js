// دالة محسنة للتحقق من توفر Firebase
function initializeFirebaseDependencies() {
    console.log("🔍 Checking Firebase dependencies...");

    // التحقق من وجود كائن Firebase
    if (typeof firebase === 'undefined') {
        console.error('❌ Firebase core library not loaded');
        return false;
    }

    // التحقق من الخدمات المطلوبة
    const requiredServices = ['auth', 'firestore', 'storage'];
    const missingServices = [];

    requiredServices.forEach(service => {
        if (typeof firebase[service] === 'undefined') {
            missingServices.push(service);
        }
    });

    if (missingServices.length > 0) {
        console.error(`❌ Missing Firebase services: ${missingServices.join(', ')}`);
        return false;
    }

    try {
        // التحقق من تهيئة التطبيق
        if (!firebase.apps || firebase.apps.length === 0) {
            console.error('❌ No Firebase app initialized');
            return false;
        }

        // تهيئة الخدمات
        window.db = firebase.firestore();
        window.storage = firebase.storage();

        console.log('✅ Firebase dependencies initialized successfully');
        console.log('📊 Services status:', {
            auth: !!firebase.auth,
            firestore: !!window.db,
            storage: !!window.storage
        });

        return true;
    } catch (error) {
        console.error('❌ Error initializing Firebase dependencies:', error);
        return false;
    }
}

// ============================================
// 1. ENHANCED PROFILE IMAGE MANAGER - FIXED
// ============================================

class ProfileImageManager {
    constructor() {
        this.maxImageSize = 2 * 1024 * 1024; // 2MB max
        this.compressionQuality = 0.8;
        this.maxWidth = 800;
        this.maxHeight = 800;
        this.isFirebaseReady = false;
        this.currentUser = null;
        this.initialize();
    }

    async initialize() {
        this.isFirebaseReady = initializeFirebaseDependencies();
        await this.getCurrentUser();
    }

    // الحصول على المستخدم الحالي بشكل آمن
    async getCurrentUser() {
        return new Promise((resolve) => {
            if (window.currentUser) {
                this.currentUser = window.currentUser;
                resolve(window.currentUser);
                return;
            }

            if (firebase.auth().currentUser) {
                this.currentUser = firebase.auth().currentUser;
                resolve(this.currentUser);
                return;
            }

            // الانتظار لمدة 3 ثوانٍ كحد أقصى
            const timeout = setTimeout(() => {
                console.warn('⚠️ User authentication timeout');
                resolve(null);
            }, 3000);

            const unsubscribe = firebase.auth().onAuthStateChanged((user) => {
                clearTimeout(timeout);
                unsubscribe();
                this.currentUser = user;
                console.log('👤 Auth state changed:', user ? user.uid : 'No user');
                resolve(user);
            });
        });
    }

    // التحقق من صحة الملف مع رسائل عربية
    validateImageFile(file) {
        if (!file) {
            throw new Error('لم يتم اختيار ملف');
        }

        if (!file.type.startsWith('image/')) {
            throw new Error('الملف المختار ليس صورة');
        }

        // التحقق من أنواع الصور المدعومة
        const supportedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
        if (!supportedTypes.includes(file.type)) {
            throw new Error('نوع الصورة غير مدعوم. الرجاء استخدام JPG, PNG, أو WebP');
        }

        if (file.size > this.maxImageSize) {
            const maxSizeMB = this.maxImageSize / 1024 / 1024;
            throw new Error(`حجم الصورة كبير جداً. الحد الأقصى المسموح: ${maxSizeMB}MB`);
        }

        return true;
    }

    // ضغط الصورة مع معالجة أفضل للأخطاء
    async compressImage(file) {
        return new Promise((resolve, reject) => {
            try {
                this.validateImageFile(file);
            } catch (error) {
                reject(error);
                return;
            }

            const reader = new FileReader();

            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    try {
                        const canvas = document.createElement('canvas');
                        const ctx = canvas.getContext('2d');

                        // حساب الأبعاد الجديدة
                        const { width, height } = this.calculateNewDimensions(img.width, img.height);
                        canvas.width = width;
                        canvas.height = height;

                        // تحسين جودة الرسم
                        ctx.imageSmoothingEnabled = true;
                        ctx.imageSmoothingQuality = 'high';
                        ctx.fillStyle = '#FFFFFF'; // خلفية بيضاء للصور الشفافة
                        ctx.fillRect(0, 0, width, height);

                        ctx.drawImage(img, 0, 0, width, height);

                        // تحويل إلى blob مع معالجة الأخطاء
                        canvas.toBlob(
                            (blob) => {
                                if (!blob) {
                                    reject(new Error('فشل في ضغط الصورة'));
                                    return;
                                }

                                console.log(`📊 Image compressed: ${file.size} → ${blob.size} bytes`);
                                resolve(blob);
                            },
                            'image/jpeg',
                            this.compressionQuality
                        );
                    } catch (error) {
                        reject(new Error(`فشل في معالجة الصورة: ${error.message}`));
                    }
                };

                img.onerror = () => reject(new Error('فشل في تحميل الصورة للمعالجة'));
                img.src = e.target.result;
            };

            reader.onerror = () => reject(new Error('فشل في قراءة ملف الصورة'));
            reader.readAsDataURL(file);
        });
    }

    // حساب الأبعاد الجديدة مع الحفاظ على النسبة
    calculateNewDimensions(originalWidth, originalHeight) {
        let newWidth = originalWidth;
        let newHeight = originalHeight;

        if (originalWidth > this.maxWidth || originalHeight > this.maxHeight) {
            const ratio = Math.min(
                this.maxWidth / originalWidth,
                this.maxHeight / originalHeight
            );

            newWidth = Math.round(originalWidth * ratio);
            newHeight = Math.round(originalHeight * ratio);
        }

        console.log(`📐 Dimensions: ${originalWidth}x${originalHeight} → ${newWidth}x${newHeight}`);
        return { width: newWidth, height: newHeight };
    }

    // رفع الصورة مع معالجة محسنة للأخطاء
    async uploadProfileImage(userId, imageFile) {
        if (!this.isFirebaseReady) {
            throw new Error('نظام التخزين غير متاح. يرجى تحديث الصفحة والمحاولة مرة أخرى.');
        }

        if (!userId) {
            throw new Error('معرف المستخدم مطلوب لرفع الصورة');
        }

        try {
            this.showUploadProgress('جاري ضغط الصورة...', 0);

            // ضغط الصورة
            const compressedBlob = await this.compressImage(imageFile);

            this.showUploadProgress('جاري رفع الصورة...', 30);

            // إنشاء مسار فريد للتخزين
            const timestamp = Date.now();
            const storagePath = `profile_pictures/${userId}/profile_${timestamp}.jpg`;
            const storageRef = firebase.storage().ref(storagePath);

            // رفع الملف مع متابعة التقدم
            const uploadTask = storageRef.put(compressedBlob, {
                contentType: 'image/jpeg',
                cacheControl: 'public, max-age=300'
            });

            // الانتظار حتى اكتمال الرفع
            await new Promise((resolve, reject) => {
                uploadTask.on('state_changed',
                    (snapshot) => {
                        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                        const uploadProgress = 30 + (progress * 0.7); // 30% إلى 100%
                        this.showUploadProgress('جاري رفع الصورة...', uploadProgress);
                    },
                    (error) => {
                        reject(error);
                    },
                    async () => {
                        resolve();
                    }
                );
            });

            this.showUploadProgress('جاري حفظ البيانات...', 95);

            // الحصول على رابط التحميل
            const downloadURL = await uploadTask.snapshot.ref.getDownloadURL();

            // حذف الصورة القديمة إذا كانت موجودة
            await this.deleteOldProfileImage(userId);

            // تحديث بيانات المستخدم في Firestore
            await this.updateUserProfile(userId, downloadURL);

            // تحديث الذاكرة المؤقتة
            this.cacheImage(userId, downloadURL);

            this.showUploadProgress('تم الرفع بنجاح!', 100);

            console.log('✅ Profile image uploaded successfully:', downloadURL);
            return downloadURL;

        } catch (error) {
            console.error('❌ Error uploading profile image:', error);
            this.showUploadError('فشل في رفع الصورة: ' + error.message);
            throw error;
        }
    }

    // عرض تقدم الرفع
    showUploadProgress(message, progress) {
        console.log(`📤 ${message} (${Math.round(progress)}%)`);
        if (typeof showToast === 'function') {
            showToast(message, 'info');
        }

        // يمكنك إضافة شريط تقدم مرئي هنا إذا أردت
        const progressElement = document.getElementById('uploadProgress');
        if (progressElement) {
            progressElement.style.width = `${progress}%`;
            progressElement.textContent = `${Math.round(progress)}%`;
        }
    }

    // عرض خطأ الرفع
    showUploadError(message) {
        console.error('❌ Upload error:', message);
        if (typeof showToast === 'function') {
            showToast(message, 'error');
        }
    }

    // تحديث ملف المستخدم
    async updateUserProfile(userId, photoURL) {
        try {
            await firebase.firestore().collection('users').doc(userId).update({
                photoURL: photoURL,
                photoUpdatedAt: firebase.firestore.FieldValue.serverTimestamp(),
                lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
            });
            console.log('✅ User profile updated successfully');
        } catch (error) {
            console.error('❌ Error updating user profile:', error);
            throw new Error('فشل في تحديث بيانات الملف الشخصي');
        }
    }

    // حذف الصورة القديمة
    async deleteOldProfileImage(userId) {
        if (!this.isFirebaseReady) return;

        try {
            const userDoc = await firebase.firestore().collection('users').doc(userId).get();
            if (userDoc.exists) {
                const userData = userDoc.data();
                if (userData.photoURL && userData.photoURL.includes('profile_pictures')) {
                    // استخراج المسار من الرابط
                    const photoURL = userData.photoURL;
                    const urlParts = photoURL.split('/');
                    const encodedPath = urlParts[urlParts.length - 1].split('?')[0];
                    const oldPath = decodeURIComponent(encodedPath);

                    if (oldPath.startsWith('profile_pictures/')) {
                        const oldRef = firebase.storage().ref().child(oldPath);
                        await oldRef.delete();
                        console.log('🗑️ Old profile image deleted');
                    }
                }
            }
        } catch (error) {
            // تجاهل الخطأ إذا لم تكن الصورة موجودة
            if (error.code !== 'storage/object-not-found') {
                console.warn('⚠️ Warning deleting old image:', error);
            }
        }
    }

    // الحصول على صورة البروفايل مع التخزين المؤقت
    async getProfileImage(userId) {
        if (!userId) {
            console.warn('⚠️ No user ID provided for profile image');
            return null;
        }

        try {
            // المحاولة من الذاكرة المؤقتة أولاً
            const cached = this.getCachedImage(userId);
            if (cached) {
                console.log('📦 Using cached profile image');
                return cached;
            }

            // الجديد من Firestore
            const userDoc = await firebase.firestore().collection('users').doc(userId).get();
            if (userDoc.exists) {
                const userData = userDoc.data();
                const photoURL = userData.photoURL;

                if (photoURL) {
                    this.cacheImage(userId, photoURL);
                    return photoURL;
                }
            }

            console.log('ℹ️ No profile image found for user:', userId);
            return null;

        } catch (error) {
            console.error('❌ Error getting profile image:', error);
            return null;
        }
    }

    // التخزين المؤقت
    cacheImage(userId, imageURL) {
        try {
            const cacheKey = `profile_img_${userId}`;
            const cacheData = {
                url: imageURL,
                timestamp: Date.now(),
                expires: Date.now() + (5 * 60 * 1000) // 5 دقائق
            };
            sessionStorage.setItem(cacheKey, JSON.stringify(cacheData));
        } catch (error) {
            console.warn('⚠️ Failed to cache image:', error);
        }
    }

    // الاسترجاع من التخزين المؤقت
    getCachedImage(userId) {
        try {
            const cacheKey = `profile_img_${userId}`;
            const cached = sessionStorage.getItem(cacheKey);

            if (cached) {
                const cacheData = JSON.parse(cached);
                if (Date.now() < cacheData.expires) {
                    return cacheData.url;
                } else {
                    sessionStorage.removeItem(cacheKey);
                }
            }
        } catch (error) {
            console.warn('⚠️ Failed to get cached image:', error);
        }
        return null;
    }
}

// ============================================
// 2. OPTIMIZED PROFILE PICTURE HANDLER - FIXED
// ============================================

async function handleProfilePictureOptimized(event) {
    const file = event.target.files[0];
    if (!file) return;

    // إعادة تعيين المدخل
    event.target.value = '';

    const preview = document.getElementById('profilePreview');
    let tempPreviewUrl = null;

    try {
        // التحقق من المستخدم الحالي أولاً
        const currentUser = await getCurrentUserSafe();
        if (!currentUser) {
            throw new Error('يجب تسجيل الدخول أولاً لتحديث صورة البروفايل');
        }

        // التحقق من صحة الملف
        window.profileImageManager.validateImageFile(file);

        // معاينة فورية
        if (preview) {
            tempPreviewUrl = URL.createObjectURL(file);
            preview.style.backgroundImage = `url('${tempPreviewUrl}')`;
            preview.style.backgroundSize = 'cover';
            preview.style.backgroundPosition = 'center';
            preview.innerHTML = '<div class="uploading-overlay">جاري الرفع...</div>';
            preview.classList.add('uploading');
        }

        // رفع الصورة
        const photoURL = await window.profileImageManager.uploadProfileImage(
            currentUser.uid,
            file
        );

        // تحديث المعاينة بالرابط الدائم
        if (preview) {
            preview.style.backgroundImage = `url('${photoURL}')`;
            preview.classList.remove('uploading');
            preview.setAttribute('data-new-photo', photoURL);
            preview.innerHTML = '<div class="success-overlay">تم الرفع ✓</div>';

            // إزالة overlay بعد ثانيتين
            setTimeout(() => {
                preview.innerHTML = '';
            }, 2000);
        }

        // تنظيف المعاينة المؤقتة
        if (tempPreviewUrl) {
            URL.revokeObjectURL(tempPreviewUrl);
        }

        // تحديث الواجهة
        await refreshUserInterface();

    } catch (error) {
        console.error('❌ Error handling profile picture:', error);

        // استعادة الحالة السابقة
        if (preview) {
            preview.classList.remove('uploading');
            preview.innerHTML = '';

            // محاولة استعادة الصورة الأصلية
            const currentUser = await getCurrentUserSafe();
            if (currentUser) {
                const currentPhoto = await window.profileImageManager.getProfileImage(currentUser.uid);
                if (currentPhoto) {
                    preview.style.backgroundImage = `url('${currentPhoto}')`;
                }
            }
        }

        // تنظيف المعاينة المؤقتة
        if (tempPreviewUrl) {
            URL.revokeObjectURL(tempPreviewUrl);
        }

        showToast('فشل في تحديث صورة البروفايل: ' + error.message, 'error');
    }
}

// ============================================
// 3. OPTIMIZED SAVE PROFILE FUNCTION - FIXED
// ============================================

async function saveProfileOptimized() {
    try {
        const nameInput = document.getElementById('profileName');
        const statusInput = document.getElementById('profileStatus');
        const preview = document.getElementById('profilePreview');

        if (!nameInput || !statusInput) {
            throw new Error('عناصر النموذج غير موجودة');
        }

        const name = nameInput.value.trim();
        const status = statusInput.value.trim();
        const newPhoto = preview ? preview.getAttribute('data-new-photo') : null;

        if (!name && !status && !newPhoto) {
            showToast('لم يتم إجراء أي تغييرات', 'info');
            return;
        }

        const currentUser = await getCurrentUserSafe();
        if (!currentUser) {
            throw new Error('يجب تسجيل الدخول لتحديث الملف الشخصي');
        }

        const updates = {};
        if (name) updates.name = name;
        if (status) updates.status = status;
        if (newPhoto) updates.photoURL = newPhoto;

        updates.lastUpdated = firebase.firestore.FieldValue.serverTimestamp();

        await firebase.firestore().collection('users').doc(currentUser.uid).update(updates);

        // إغلاق النافذة
        if (typeof closeModal === 'function') {
            closeModal('profileModal');
        }

        // تحديث الواجهة
        await refreshUserInterface();

        showToast('تم تحديث الملف الشخصي بنجاح', 'success');

        // إعادة تعيين السمة
        if (preview) {
            preview.removeAttribute('data-new-photo');
        }

    } catch (error) {
        console.error('❌ Error saving profile:', error);
        showToast('فشل في تحديث الملف الشخصي: ' + error.message, 'error');
    }
}

// ============================================
// 4. UTILITY FUNCTIONS - NEW
// ============================================

// الحصول على المستخدم الحالي بشكل آمن
async function getCurrentUserSafe() {
    if (window.currentUser) return window.currentUser;
    if (firebase.auth().currentUser) return firebase.auth().currentUser;

    return new Promise((resolve) => {
        const unsubscribe = firebase.auth().onAuthStateChanged((user) => {
            unsubscribe();
            window.currentUser = user;
            resolve(user);
        });

        // timeout after 5 seconds
        setTimeout(() => {
            unsubscribe();
            resolve(null);
        }, 5000);
    });
}

// تحديث الواجهة
async function refreshUserInterface() {
    try {
        if (typeof loadUserData === 'function') {
            await loadUserData();
        }

        if (typeof debounceRenderSidebar === 'function') {
            debounceRenderSidebar();
        }

        // تحديث أي عناصر أخرى تعتمد على بيانات المستخدم
        const userElements = document.querySelectorAll('[data-user-data]');
        userElements.forEach(element => {
            element.dispatchEvent(new CustomEvent('userDataUpdated'));
        });
    } catch (error) {
        console.warn('⚠️ Error refreshing UI:', error);
    }
}

// دالة showToast افتراضية
if (typeof showToast === 'undefined') {
    window.showToast = function (message, type = 'info') {
        console.log(`🔔 ${type.toUpperCase()}: ${message}`);
        // يمكن إضافة تنفيذ واجهة هنا
    };
}

// ============================================
// 5. INITIALIZATION & COMPATIBILITY - FIXED
// ============================================

// تهيئة النظام عند تحميل الصفحة
async function initializeProfileSystem() {
    console.log('🚀 Initializing Profile Image System...');

    try {
        // الانتظار حتى يتم تحميل Firebase بالكامل
        if (typeof firebase === 'undefined') {
            console.error('❌ Firebase not loaded, retrying in 1 second...');
            setTimeout(initializeProfileSystem, 1000);
            return;
        }

        // تهيئة مدير الصور
        window.profileImageManager = new ProfileImageManager();

        // الانتظار حتى يصبح النظام جاهزاً
        setTimeout(() => {
            console.log('✅ Profile Image System initialized successfully');
            setupCompatibility();
        }, 1000);

    } catch (error) {
        console.error('❌ Failed to initialize profile system:', error);
    }
}

// إعداد التوافق مع الدوال القديمة
function setupCompatibility() {
    // استبدال الدوال القديمة إذا كانت موجودة
    if (typeof handleProfilePicture !== 'undefined') {
        window.handleProfilePicture = handleProfilePictureOptimized;
        console.log('✅ Replaced handleProfilePicture with optimized version');
    }

    if (typeof saveProfile !== 'undefined') {
        window.saveProfile = saveProfileOptimized;
        console.log('✅ Replaced saveProfile with optimized version');
    }

    // إضافة مستمعات الأحداث إذا لزم الأمر
    const profileInput = document.querySelector('input[type="file"][accept^="image"]');
    if (profileInput && !profileInput.hasAttribute('data-optimized')) {
        profileInput.addEventListener('change', handleProfilePictureOptimized);
        profileInput.setAttribute('data-optimized', 'true');
    }
}

// ============================================
// 6. ERROR HANDLING & DEBUGGING
// ============================================

// معالجة الأخطاء العالمية
window.addEventListener('error', (event) => {
    console.error('🌐 Global error:', event.error);
});

window.addEventListener('unhandledrejection', (event) => {
    console.error('🔴 Unhandled promise rejection:', event.reason);
});

// تشغيل التهيئة
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeProfileSystem);
} else {
    initializeProfileSystem();
}

// تصدير للاستخدام في ملفات أخرى
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        ProfileImageManager,
        handleProfilePictureOptimized,
        saveProfileOptimized,
        initializeProfileSystem
    };
}

console.log('📁 Performance Profile System loaded successfully');

// ============================================
// ONLINE STATUS SYSTEM
// ============================================

let onlineStatusListeners = new Map();
let userStatusRef = null;

// ============================================
// INITIALIZE ONLINE STATUS SYSTEM
// ============================================
function initializeOnlineStatusSystem() {
    if (!currentUser) {
        console.warn('⚠️ No current user found for online status system');
        return;
    }

    try {
        // إعداد مرجع حالة المستخدم
        userStatusRef = db.collection('users').doc(currentUser.uid);

        // إعداد نظام الحضور
        setupPresenceSystem();

        // مراقبة تغييرات الاتصال
        setupConnectionMonitoring();

        // تحديث الحالة عند تحميل الصفحة
        updateUserOnlineStatus(true);

        // مراقبة حالة المستخدمين الآخرين
        listenToUsersOnlineStatus();

        console.log('✅ Online Status System Initialized for user:', currentUser.uid);
    } catch (error) {
        console.error('❌ Error initializing online status system:', error);
    }
}

// ============================================
// PRESENCE SYSTEM
// ============================================
function setupPresenceSystem() {
    // تحديث الحالة عند إغلاق الصفحة
    window.addEventListener('beforeunload', () => {
        // استخدام localStorage كحل بديل للتحديث المتزامن
        localStorage.setItem('lastOnlineStatus', 'offline');
        updateUserOnlineStatus(false, true);
    });

    // مراقبة حالة الصفحة (التبويب مخفي/ظاهر)
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            updateUserOnlineStatus(false);
        } else {
            updateUserOnlineStatus(true);
        }
    });

    // مراقبة فقدان التركيز
    window.addEventListener('blur', () => {
        updateLastSeen();
    });

    window.addEventListener('focus', () => {
        updateUserOnlineStatus(true);
    });

    // تحديث دوري للحالة (كل 30 ثانية)
    const statusInterval = setInterval(() => {
        if (currentUser && !document.hidden) {
            updateUserOnlineStatus(true);
        }
    }, 30000);

    // Heartbeat - نبضات القلب للتأكد من الاتصال
    const heartbeatInterval = setInterval(() => {
        if (currentUser && !document.hidden) {
            sendHeartbeat();
        }
    }, 15000); // كل 15 ثانية

    // تخزين معرفات الـ intervals للتنظيف لاحقاً
    window.onlineStatusIntervals = {
        status: statusInterval,
        heartbeat: heartbeatInterval
    };
}

// ============================================
// UPDATE USER ONLINE STATUS
// ============================================
async function updateUserOnlineStatus(online, isSync = false) {
    if (!currentUser || !userStatusRef) {
        console.warn('⚠️ Cannot update online status: No user or user reference');
        return;
    }

    // Respect user's preference to hide online status
    if (online === true && typeof settings !== 'undefined' && settings && settings.online === false) {
        // User has disabled showing online status; do not set to true
        console.debug('Skipping setting online=true because user turned off online visibility');
        return;
    }

    const updateData = {
        online: online,
        lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
        lastHeartbeat: firebase.firestore.FieldValue.serverTimestamp()
    };

    try {
        if (isSync) {
            // محاولة التحديث المتزامن باستخدام fetch مع keepalive
            const projectId = db.app.options.projectId;
            const path = `projects/${projectId}/databases/(default)/documents/users/${currentUser.uid}`;

            // هذا مثال - قد تحتاج لتعديله حسب إعداداتك
            fetch(`https://firestore.googleapis.com/v1/${path}?updateMask.fieldPaths=online&updateMask.fieldPaths=lastSeen&updateMask.fieldPaths=lastHeartbeat`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    fields: {
                        online: { booleanValue: online },
                        lastSeen: { timestampValue: new Date().toISOString() },
                        lastHeartbeat: { timestampValue: new Date().toISOString() }
                    }
                }),
                keepalive: true // يسمح بالطلب حتى بعد إغلاق الصفحة
            }).catch(console.error);
        } else {
            await userStatusRef.update(updateData);
        }

        // تحديث UI المحلي
        updateLocalOnlineStatusUI(currentUser.uid, online);

    } catch (error) {
        console.error('❌ Error updating online status:', error);

        // محاولة بديلة باستخدام set مع merge
        try {
            await userStatusRef.set(updateData, { merge: true });
        } catch (secondError) {
            console.error('❌ Second attempt failed:', secondError);
        }
    }
}

// ============================================
// SEND HEARTBEAT
// ============================================
async function sendHeartbeat() {
    if (!currentUser || !userStatusRef) return;

    try {
        await userStatusRef.update({
            lastHeartbeat: firebase.firestore.FieldValue.serverTimestamp()
        });
    } catch (error) {
        console.error('❌ Heartbeat error:', error);
    }
}

// ============================================
// UPDATE LAST SEEN
// ============================================
async function updateLastSeen() {
    if (!currentUser || !userStatusRef) return;

    try {
        await userStatusRef.update({
            lastSeen: firebase.firestore.FieldValue.serverTimestamp()
        });
    } catch (error) {
        console.error('❌ Error updating last seen:', error);
    }
}

// ============================================
// LISTEN TO USERS ONLINE STATUS
// ============================================
function listenToUsersOnlineStatus() {
    if (!currentUser) return;

    try {
        // الاستماع لحالة جهات الاتصال
        const userDoc = db.collection('users').doc(currentUser.uid);

        userDoc.get().then(doc => {
            if (doc.exists) {
                const contacts = doc.data()?.contacts || [];

                contacts.forEach(contactId => {
                    listenToUserStatus(contactId);
                });
            }
        });

        // الاستماع لتحديثات جهات الاتصال
        userDoc.onSnapshot(snapshot => {
            if (snapshot.exists) {
                const contacts = snapshot.data()?.contacts || [];

                contacts.forEach(contactId => {
                    if (!onlineStatusListeners.has(contactId)) {
                        listenToUserStatus(contactId);
                    }
                });
            }
        }, error => {
            console.error('❌ Error listening to contacts:', error);
        });
    } catch (error) {
        console.error('❌ Error setting up users status listener:', error);
    }
}

// ============================================
// LISTEN TO SPECIFIC USER STATUS
// ============================================
function listenToUserStatus(userId) {
    if (!userId || onlineStatusListeners.has(userId)) return;

    try {
        const unsubscribe = db.collection('users').doc(userId).onSnapshot(snapshot => {
            if (!snapshot.exists) return;

            const userData = snapshot.data();
            const isOnline = determineOnlineStatus(userData);

            // تحديث البيانات المخزنة مؤقتاً
            if (window.allContactsData && window.allContactsData.has(userId)) {
                const contactData = window.allContactsData.get(userId);
                contactData.online = isOnline;
                contactData.lastSeen = userData.lastSeen;
                contactData.lastHeartbeat = userData.lastHeartbeat;
                window.allContactsData.set(userId, contactData);
            }

            // تحديث UI
            updateUserStatusInUI(userId, isOnline, userData.lastSeen);
        }, error => {
            console.error(`❌ Error listening to user ${userId} status:`, error);
        });

        onlineStatusListeners.set(userId, unsubscribe);
    } catch (error) {
        console.error(`❌ Error setting up listener for user ${userId}:`, error);
    }
}

// ============================================
// DETERMINE ONLINE STATUS
// ============================================
function determineOnlineStatus(userData) {
    if (!userData) return false;

    // إذا كانت الحالة online = true
    if (userData.online === true) {
        // التحقق من آخر نبضة قلب (heartbeat)
        if (userData.lastHeartbeat) {
            const lastHeartbeat = userData.lastHeartbeat.toDate();
            const now = new Date();
            const diff = now - lastHeartbeat;

            // إذا كانت آخر نبضة قلب أقل من دقيقتين
            return diff < 120000; // 120 ثانية
        }

        // إذا لم يكن هناك heartbeat، استخدم lastSeen
        if (userData.lastSeen) {
            const lastSeen = userData.lastSeen.toDate();
            const now = new Date();
            const diff = now - lastSeen;

            // إذا كان آخر ظهور أقل من 3 دقائق
            return diff < 180000; // 180 ثانية
        }
    }

    return false;
}

// ============================================
// UPDATE USER STATUS IN UI
// ============================================
function updateUserStatusInUI(userId, isOnline, lastSeen) {
    if (!userId) return;

    // تحديث في القائمة الجانبية
    const contactItem = document.querySelector(`.contact-item[data-id="${userId}"]`);
    if (contactItem) {
        const statusElement = contactItem.querySelector('.contact-status');
        const onlineIndicator = contactItem.querySelector('.online-indicator');

        if (statusElement) {
            if (isOnline) {
                statusElement.textContent = 'Online';
                statusElement.style.color = 'var(--success, #28a745)';
            } else {
                statusElement.textContent = formatLastSeen(lastSeen);
                statusElement.style.color = 'var(--text-secondary, #6c757d)';
            }
        }

        // إضافة/إزالة مؤشر الأونلاين
        const avatarElement = contactItem.querySelector('.contact-avatar');
        if (avatarElement) {
            if (isOnline) {
                if (!onlineIndicator) {
                    const indicator = document.createElement('div');
                    indicator.className = 'online-indicator';
                    indicator.style.cssText = 'width: 12px; height: 12px; background: var(--success, #28a745); border: 2px solid white; border-radius: 50%; position: absolute; bottom: 0; right: 0;';
                    avatarElement.style.position = 'relative';
                    avatarElement.appendChild(indicator);
                }
            } else {
                if (onlineIndicator) {
                    onlineIndicator.remove();
                }
            }
        }
    }

    // تحديث في منطقة الدردشة النشطة
    if (window.currentChat && window.currentChat.uid === userId) {
        const chatStatusElement = document.getElementById('chatUserStatus');
        if (chatStatusElement) {
            if (isOnline) {
                chatStatusElement.textContent = 'Online';
                chatStatusElement.style.color = 'var(--success, #28a745)';
            } else {
                chatStatusElement.textContent = formatLastSeen(lastSeen);
                chatStatusElement.style.color = 'var(--text-secondary, #6c757d)';
            }
        }
    }
}

// ============================================
// UPDATE LOCAL ONLINE STATUS UI
// ============================================
function updateLocalOnlineStatusUI(userId, isOnline) {
    if (!userId) return;

    // تحديث حالة المستخدم الحالي في الواجهة
    const headerAvatar = document.getElementById('headerAvatar');
    if (headerAvatar && userId === currentUser.uid) {
        if (isOnline) {
            headerAvatar.classList.add('online');
        } else {
            headerAvatar.classList.remove('online');
        }
    }
}

// ============================================
// FORMAT LAST SEEN
// ============================================
function formatLastSeen(lastSeenTimestamp) {
    if (!lastSeenTimestamp) return 'Offline';

    try {
        const lastSeen = lastSeenTimestamp.toDate();
        const now = new Date();
        const diff = now - lastSeen;

        // أقل من دقيقة
        if (diff < 60000) {
            return 'Just now';
        }

        // أقل من ساعة
        if (diff < 3600000) {
            const minutes = Math.floor(diff / 60000);
            return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
        }

        // أقل من يوم
        if (diff < 86400000) {
            const hours = Math.floor(diff / 3600000);
            return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
        }

        // أقل من أسبوع
        if (diff < 604800000) {
            const days = Math.floor(diff / 86400000);
            return `${days} ${days === 1 ? 'day' : 'days'} ago`;
        }

        // أكثر من أسبوع
        return lastSeen.toLocaleDateString();
    } catch (error) {
        console.error('Error formatting last seen:', error);
        return 'Offline';
    }
}

// ============================================
// CONNECTION MONITORING
// ============================================
function setupConnectionMonitoring() {
    // مراقبة حالة الاتصال بالإنترنت
    window.addEventListener('online', handleOnlineEvent);
    window.addEventListener('offline', handleOfflineEvent);

    // التحقق من حالة الاتصال الأولية
    if (navigator.onLine) {
        updateUserOnlineStatus(true);
    } else {
        updateUserOnlineStatus(false);
    }
}

async function handleOnlineEvent() {
    console.log('🟢 Internet connection restored');
    await updateUserOnlineStatus(true);
    if (window.showToast) {
        showToast('Connection restored', 'success');
    }
}

async function handleOfflineEvent() {
    console.log('🔴 Internet connection lost');
    await updateUserOnlineStatus(false);
    if (window.showToast) {
        showToast('You are offline', 'warning');
    }
}

// ============================================
// CLEANUP LISTENERS
// ============================================
function cleanupOnlineStatusListeners() {
    // إلغاء جميع الاستماعات
    onlineStatusListeners.forEach((unsubscribe, userId) => {
        try {
            unsubscribe();
        } catch (error) {
            console.error(`Error unsubscribing from user ${userId}:`, error);
        }
    });
    onlineStatusListeners.clear();

    // تنظيف الـ intervals
    if (window.onlineStatusIntervals) {
        clearInterval(window.onlineStatusIntervals.status);
        clearInterval(window.onlineStatusIntervals.heartbeat);
        window.onlineStatusIntervals = null;
    }
}

// ============================================
// REFRESH ONLINE STATUS
// ============================================
async function refreshOnlineStatus() {
    if (!currentUser) return;

    try {
        // إعادة تحميل حالة جميع جهات الاتصال
        const userDoc = await db.collection('users').doc(currentUser.uid).get();
        if (!userDoc.exists) return;

        const contacts = userDoc.data()?.contacts || [];

        for (const contactId of contacts) {
            try {
                const contactDoc = await db.collection('users').doc(contactId).get();
                if (contactDoc.exists) {
                    const userData = contactDoc.data();
                    const isOnline = determineOnlineStatus(userData);

                    // تحديث البيانات المخزنة
                    if (window.allContactsData && window.allContactsData.has(contactId)) {
                        const contactData = window.allContactsData.get(contactId);
                        contactData.online = isOnline;
                        contactData.lastSeen = userData.lastSeen;
                        window.allContactsData.set(contactId, contactData);
                    }

                    // تحديث UI
                    updateUserStatusInUI(contactId, isOnline, userData.lastSeen);
                }
            } catch (contactError) {
                console.error(`Error refreshing status for contact ${contactId}:`, contactError);
            }
        }

        console.log('✅ Online status refreshed for all contacts');
    } catch (error) {
        console.error('❌ Error refreshing online status:', error);
    }
}

// ============================================
// INTEGRATION WITH EXISTING SYSTEM
// ============================================

// دالة مساعدة للتحقق من وجود الدوال الأصلية
function safeFunctionCall(originalFn, ...args) {
    if (typeof originalFn === 'function') {
        return originalFn(...args);
    }
    return null;
}

// تعديل دالة renderChatItem الموجودة
if (typeof window.renderChatItem !== 'undefined') {
    const originalRenderChatItem = window.renderChatItem;
    window.renderChatItem = function (chatData, type) {
        // استدعاء الدالة الأصلية
        const result = safeFunctionCall(originalRenderChatItem, chatData, type);

        // إضافة الاستماع للحالة إذا كان جهة اتصال
        if (type === 'contact' && chatData && chatData.uid) {
            listenToUserStatus(chatData.uid);
        }

        return result;
    };
}

// تعديل دالة openChat الموجودة
if (typeof window.openChat !== 'undefined') {
    const originalOpenChat = window.openChat;
    window.openChat = async function (chatData, type) {
        // استدعاء الدالة الأصلية
        const result = await safeFunctionCall(originalOpenChat, chatData, type);

        // تحديث الحالة في رأس الدردشة
        if (type === 'contact' && chatData && chatData.uid) {
            try {
                const userData = await db.collection('users').doc(chatData.uid).get();
                if (userData.exists) {
                    const isOnline = determineOnlineStatus(userData.data());
                    updateUserStatusInUI(chatData.uid, isOnline, userData.data().lastSeen);
                }
            } catch (error) {
                console.error('Error updating chat status:', error);
            }
        }

        return result;
    };
}

// ============================================
// AUTO-INITIALIZE ON AUTH STATE CHANGE
// ============================================
if (typeof auth !== 'undefined') {
    // حفظ المعالج الأصلي إذا كان موجوداً
    const originalAuthStateHandler = auth.onAuthStateChanged;

    auth.onAuthStateChanged(async (user) => {
        // استدعاء المعالج الأصلي إذا كان موجوداً
        if (originalAuthStateHandler) {
            await originalAuthStateHandler(user);
        }

        if (user) {
            window.currentUser = user;
            // تهيئة نظام الحالة بعد تأخير بسيط
            setTimeout(() => {
                initializeOnlineStatusSystem();
            }, 1000);
        } else {
            // تنظيف عند تسجيل الخروج
            cleanupOnlineStatusListeners();
            window.currentUser = null;
        }
    });
}

// ============================================
// EXPORT FUNCTIONS
// ============================================
window.initializeOnlineStatusSystem = initializeOnlineStatusSystem;
window.updateUserOnlineStatus = updateUserOnlineStatus;
window.refreshOnlineStatus = refreshOnlineStatus;
window.formatLastSeen = formatLastSeen;
window.cleanupOnlineStatusListeners = cleanupOnlineStatusListeners;

console.log('📱 Online Status System Script Loaded Successfully');
