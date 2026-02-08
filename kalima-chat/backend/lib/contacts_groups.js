function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('notificationToast');
    if (!toast) return;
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

    setTimeout(() => {
        toast.classList.remove('active');
    }, 3000);
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove('active');
}

function debounceRenderSidebar() {
    clearTimeout(window.updateSidebarTimeout);
    window.updateSidebarTimeout = setTimeout(() => {
        if (typeof renderSidebarChats === 'function') renderSidebarChats();
    }, 100);
}

async function addContact() {
    if (!currentUser) {
        showToast('You must be logged in to add contacts.', 'error');
        return;
    }

    const emailInput = document.getElementById('contactEmail');
    if (!emailInput) {
        showToast('Email input not found.', 'error');
        return;
    }

    const email = emailInput.value.trim().toLowerCase();
    if (!email) {
        showToast('Please enter an email address.', 'error');
        return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        showToast('Please enter a valid email address.', 'error');
        return;
    }

    try {
        const userQuery = await db.collection('users').where('email', '==', email).get();
        if (userQuery.empty) {
            showToast('User not found with this email.', 'error');
            return;
        }

        const contactData = userQuery.docs[0].data();
        if (contactData.uid === currentUser.uid) {
            showToast('You cannot add yourself.', 'error');
            return;
        }

        const currentUserDoc = await db.collection('users').doc(currentUser.uid).get();
        const currentContacts = currentUserDoc.data()?.contacts || [];

        if (currentContacts.includes(contactData.uid)) {
            showToast('This user is already in your contacts.', 'info');
            closeModal('addContactModal');
            return;
        }

        const batch = db.batch();
        batch.update(db.collection('users').doc(currentUser.uid), {
            contacts: firebase.firestore.FieldValue.arrayUnion(contactData.uid)
        });
        batch.update(db.collection('users').doc(contactData.uid), {
            contacts: firebase.firestore.FieldValue.arrayUnion(currentUser.uid)
        });

        await batch.commit();

        closeModal('addContactModal');
        emailInput.value = '';
        showToast(`Added ${contactData.name} successfully!`, 'success');
        debounceRenderSidebar();

    } catch (error) {
        console.error('Error adding contact:', error);
        showToast('Failed to add contact.', 'error');
    }
}

function searchContacts() {
    const searchTerm = document.getElementById('searchContacts')?.value.toLowerCase().trim();
    const chatItems = document.querySelectorAll('.contact-item');

    let foundCount = 0;
    chatItems.forEach(item => {
        const name = item.querySelector('.contact-name')?.textContent.toLowerCase();
        const lastMsg = item.querySelector('.contact-last-msg')?.textContent.toLowerCase() || '';
        const matches = name.includes(searchTerm) || lastMsg.includes(searchTerm);
        item.style.display = matches ? 'flex' : 'none';
        if (matches) foundCount++;
    });

    const noResults = document.getElementById('noSearchResults');
    const contactsList = document.getElementById('contactsList');

    if (foundCount === 0 && searchTerm.length > 0) {
        if (!noResults) {
            const noResultsDiv = document.createElement('div');
            noResultsDiv.id = 'noSearchResults';
            noResultsDiv.className = 'no-results';
            noResultsDiv.innerHTML = `
                <i class="fas fa-search"></i>
                <p>No contacts found for "${escapeHtml(searchTerm)}"</p>
            `;
            contactsList.appendChild(noResultsDiv);
        }
    } else if (noResults) {
        noResults.remove();
    }
}
