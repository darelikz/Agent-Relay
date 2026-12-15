import assert from 'node:assert/strict';

export async function assertConversationViewport(page) {
  const layout = await page.evaluate(() => {
    const rect = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const value = element.getBoundingClientRect();
      return { top: value.top, bottom: value.bottom, width: value.width, height: value.height };
    };
    return { width: innerWidth, height: innerHeight, scrollY,
      documentHeight: document.documentElement.scrollHeight, documentWidth: document.documentElement.scrollWidth,
      composer: rect('.conversation-composer'), messages: rect('.conversation-messages'),
      header: rect('.conversation-header') };
  });
  assert.ok(layout.documentHeight <= layout.height + 1, `Outer page must fit viewport: ${JSON.stringify(layout)}`);
  assert.ok(layout.documentWidth <= layout.width + 1, 'No horizontal document overflow');
  assert.equal(layout.scrollY, 0, 'No page scrolling required to reach conversation');
  for (const key of ['composer', 'header']) {
    assert.ok(layout[key]?.top >= 0 && layout[key]?.bottom <= layout.height + 1,
      `${key} must remain fully visible: ${JSON.stringify(layout)}`);
  }
  assert.ok(layout.messages?.height >= 120, 'Messages retain a usable scroll region');
  return layout;
}
