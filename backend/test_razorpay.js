const Razorpay = require('razorpay');

const rzp = new Razorpay({
    key_id: 'rzp_test_xDp4iQDpmrSjsL',
    key_secret: 'mDLxFCfBNzBwpR33RliORFIN'
});

async function run() {
    try {
        const paymentLink = await rzp.paymentLink.create({
            amount: 1000, // Rs. 10
            currency: 'INR',
            description: 'Test booking payment link',
            customer: {
                name: 'Jane Client',
                contact: '9876543210',
                email: 'jane@client.com',
            },
            notify: {
                sms: false,
                email: false,
            },
            callback_url: 'http://localhost:3002/booking-status/123',
            callback_method: 'get',
        });
        console.log('Payment Link created successfully:', paymentLink.short_url);
    } catch (err) {
        console.error('Error creating link:', err);
    }
}

run();
