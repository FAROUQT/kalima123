
// FAQ Toggle Function
function toggleFAQ(element) {
    const answer = element.nextElementSibling;
    const isActive = element.classList.contains('active');

    // Close all FAQs
    document.querySelectorAll('.faq-question').forEach(q => {
        q.classList.remove('active');
        q.nextElementSibling.classList.remove('show');
    });

    // Toggle current FAQ
    if (!isActive) {
        element.classList.add('active');
        answer.classList.add('show');
    }
}

// Form Submission
document.getElementById('supportForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const submitBtn = document.getElementById('submitBtn');
    const alertBox = document.getElementById('alertBox');
    const alertMessage = document.getElementById('alertMessage');

    // Disable button and show loading
    submitBtn.disabled = true;
    submitBtn.classList.add('loading');

    try {
        const formData = {
            name: document.getElementById('name').value.trim(),
            email: document.getElementById('email').value.trim(),
            phone: document.getElementById('phone').value.trim() || 'Not provided',
            category: document.getElementById('category').value,
            priority: document.getElementById('priority').value,
            subject: document.getElementById('subject').value.trim(),
            message: document.getElementById('message').value.trim(),
            status: 'pending',
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            timestamp: new Date().toISOString()
        };

        // Add to Firestore
        const docRef = await db.collection('support_tickets').add(formData);

        // Show success message
        alertBox.className = 'alert alert-success show';
        alertMessage.textContent = `Your support request has been submitted successfully! Ticket ID: ${docRef.id.substring(0, 8)}. We'll get back to you within 24 hours.`;

        // Reset form
        document.getElementById('supportForm').reset();

        // Scroll to alert
        alertBox.scrollIntoView({ behavior: 'smooth', block: 'center' });

        // Hide alert after 8 seconds
        setTimeout(() => {
            alertBox.classList.remove('show');
        }, 8000);

    } catch (error) {
        console.error('Error submitting support request:', error);
        alertBox.className = 'alert alert-error show';
        alertMessage.textContent = 'Failed to submit your request. Please try again or contact us directly via email.';

        setTimeout(() => {
            alertBox.classList.remove('show');
        }, 5000);
    } finally {
        // Re-enable button
        submitBtn.disabled = false;
        submitBtn.classList.remove('loading');
    }
});
