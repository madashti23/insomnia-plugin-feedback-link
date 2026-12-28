'use strict';

const { requestFeedbackLink } = require('./lib/feedback-link');

module.exports.templateTags = [
  {
    name: 'feedbacklink',
    displayName: 'Feedback link',
    description: 'Requests a feedback link and inserts it into the request.',
    args: [
      { displayName: 'API key', type: 'string', defaultValue: '' },
      { displayName: 'Form ID', type: 'string', defaultValue: '' },
      { displayName: 'Event type', type: 'string', defaultValue: 'request.sent' },
      { displayName: 'Details', type: 'string', defaultValue: '' },
      { displayName: 'Customer reference', type: 'string', defaultValue: '' }
    ],
    async run(context, apiKey, formId, eventType, details, customerReference) {
      return requestFeedbackLink({ apiKey, formId, eventType, details, customerReference });
    }
  }
];
