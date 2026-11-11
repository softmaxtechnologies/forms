import { genId } from './shared';

const f = (type, label, extra = {}) => ({
  id: genId('f'), type, label, description: '', required: false, ...extra,
});

export const TEMPLATES = [
  {
    key: 'blank',
    emoji: '✨',
    name: 'Blank form',
    description: 'Start from scratch',
    build: () => ({
      title: 'Untitled form',
      description: '',
      fields: [f('short', 'Your question', { required: true })],
    }),
  },
  {
    key: 'contact',
    emoji: '💬',
    name: 'Contact us',
    description: 'Name, email and a message',
    build: () => ({
      title: 'Contact us',
      description: 'Send us a message and we will get back to you soon.',
      fields: [
        f('short', 'Full name', { required: true }),
        f('email', 'Email address', { required: true }),
        f('dropdown', 'Topic', { options: ['General question', 'Support', 'Feedback', 'Partnership'] }),
        f('long', 'Your message', { required: true }),
      ],
    }),
  },
  {
    key: 'survey',
    emoji: '📊',
    name: 'Customer survey',
    description: 'Rating, choices and feedback',
    build: () => ({
      title: 'Customer satisfaction survey',
      description: 'It takes less than a minute. Thank you for your honest feedback!',
      fields: [
        f('rating', 'How would you rate your experience?', { required: true }),
        f('radio', 'How did you hear about us?', { options: ['Search engine', 'Social media', 'Friend or colleague', 'Other'] }),
        f('checkbox', 'Which features do you use?', { options: ['Forms', 'Google Sheets sync', 'Embed on my site', 'Sign-in protection'] }),
        f('long', 'What can we improve?'),
      ],
    }),
  },
  {
    key: 'rsvp',
    emoji: '🎉',
    name: 'Event RSVP',
    description: 'Attendance, guests, food',
    build: () => ({
      title: 'Event RSVP',
      description: 'Please let us know if you can make it.',
      fields: [
        f('short', 'Your name', { required: true }),
        f('email', 'Email', { required: true }),
        f('radio', 'Will you attend?', { required: true, options: ['Yes, count me in', 'Maybe', 'Sorry, I cannot make it'] }),
        f('number', 'Number of guests'),
        f('checkbox', 'Food preference', { options: ['Vegetarian', 'Vegan', 'Gluten-free', 'No preference'] }),
      ],
    }),
  },
];
