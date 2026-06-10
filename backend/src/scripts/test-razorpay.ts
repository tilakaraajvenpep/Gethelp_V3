import Razorpay from 'razorpay';
import { config } from '../config';

async function testRazorpay() {
    const razorpay = new Razorpay({
        key_id: config.razorpay.keyId,
        key_secret: config.razorpay.keySecret,
    });

    try {
        console.log('Using Key ID:', config.razorpay.keyId);
        // Try creating a test payment link
        const paymentLink = await razorpay.paymentLink.create({
            amount: 50000, // Rs. 500
            currency: 'INR',
            description: 'Test payment link',
            customer: {
                name: 'Jane Client',
                contact: '+919123456789',
                email: 'jane@client.com',
            },
            notify: {
                sms: true,
                email: true,
            },
            reminder_enable: true,
            callback_url: 'http://localhost:3002/booking-status/test-id',
            callback_method: 'get',
        });

        console.log('Success!', paymentLink);
    } catch (err: any) {
        console.error('Error creating payment link:');
        console.dir(err, { depth: null });
    }
}

testRazorpay();
