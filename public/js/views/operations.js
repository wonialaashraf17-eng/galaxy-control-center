/* Galaxy Control Center: read-only foundations for backend-dependent modules. */
(() => {
  'use strict';
  const definitions = [
    ['advertising', 'Advertising Centre', 'advertising.read', ['Campaigns', 'Advertisements', 'Performance', 'Pricing']],
    ['finance', 'Financial Centre', 'finance.read', ['Revenue', 'Transactions', 'Payment Reports']],
    ['notifications', 'Notifications Centre', 'notifications.read', ['Templates', 'Delivery history']],
    ['support', 'Support Centre', 'support.read', ['Tickets', 'Escalations']]
  ];
  for (const [route, title, permission, sections] of definitions) {
    Console.register(route, {
      title, permission, subtitle: 'Integration foundation',
      async render(host) {
        const heading = document.createElement('h2');
        heading.textContent = title;
        const notice = document.createElement('p');
        notice.textContent = 'This module requires authorised Galaxy backend endpoints. No live data or actions are available yet.';
        const list = document.createElement('ul');
        for (const section of sections) {
          const item = document.createElement('li');
          item.textContent = section;
          list.appendChild(item);
        }
        host.replaceChildren(heading, notice, list);
      }
    });
  }
})();
