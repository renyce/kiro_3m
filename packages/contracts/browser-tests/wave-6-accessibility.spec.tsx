import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/experimental-ct-react';

import {
  EntryRecoveryStory,
  ExpiryTransitionStory,
  FirstLoadOfflineStory,
  InteractiveExperienceStory,
  LiveRegionTransitionStory,
  StateExperienceStory,
} from './wave-6-accessibility.stories.js';

async function expectWcag22Aa(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
}

async function expectAllTouchTargets(page: Page): Promise<void> {
  const controls = page.locator(
    'button:not([disabled]), textarea:not([disabled]), input[type="radio"]:not([disabled])',
  );
  expect(await controls.count()).toBeGreaterThan(0);
  for (let index = 0; index < await controls.count(); index += 1) {
    const control = controls.nth(index);
    const box = await control.evaluate((element) => {
      const target = element instanceof HTMLInputElement && element.type === 'radio'
        ? element.closest('label')
        : element;
      const rect = target?.getBoundingClientRect();
      return rect === undefined ? null : { width: rect.width, height: rect.height };
    });
    expect(box, `target ${index} must be rendered`).not.toBeNull();
    expect(box!.width, `target ${index} width`).toBeGreaterThanOrEqual(44);
    expect(box!.height, `target ${index} height`).toBeGreaterThanOrEqual(44);
  }
}

async function expectReflowWithoutClipping(page: Page, root: Locator): Promise<void> {
  const result = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth,
  }));
  expect(result.documentWidth).toBeLessThanOrEqual(result.viewportWidth);

  const clipped = await root.locator('h1, h2, legend, label, p, button, textarea').evaluateAll(
    (elements) => elements
      .filter((element) => {
        const style = getComputedStyle(element);
        return style.display !== 'none' && style.visibility !== 'hidden';
      })
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const horizontallyOutside = rect.left < -0.5 || rect.right > document.documentElement.clientWidth + 0.5;
        const clipsOwnContent = ['hidden', 'clip'].includes(style.overflowX) && element.scrollWidth > element.clientWidth;
        return horizontallyOutside || clipsOwnContent;
      })
      .map((element) => element.tagName),
  );
  expect(clipped).toEqual([]);
}

async function expectReducedMotion(page: Page, root: Locator): Promise<void> {
  const durations = await root.locator('.companion-chat-shell, .companion-chat-shell *').evaluateAll(
    (elements) => elements.map((element) => {
      const style = getComputedStyle(element);
      return {
        animation: Number.parseFloat(style.animationDuration),
        transition: Number.parseFloat(style.transitionDuration),
        scrollBehavior: style.scrollBehavior,
      };
    }),
  );
  expect(durations.length).toBeGreaterThan(0);
  for (const duration of durations) {
    expect(duration.animation).toBeLessThanOrEqual(0.00001);
    expect(duration.transition).toBeLessThanOrEqual(0.00001);
    expect(duration.scrollBehavior).toBe('auto');
  }
}

test.describe('Wave 6 mounted WCAG 2.2 AA mobile-browser contract', () => {
  test('supports real keyboard, touch, answer, and Q&A interactions with visible focus', async ({ mount, page, browserName }) => {
    const component = await mount(<InteractiveExperienceStory />);
    await expectWcag22Aa(page);

    const expectedFocusOrder = [
      component.getByRole('button', { name: 'General' }),
      component.getByRole('button', { name: 'Enthusiast' }),
      component.getByRole('radio').first(),
      component.getByRole('textbox', { name: 'Your question' }),
      component.getByRole('button', { name: 'Ask' }),
    ];
    const focusTraversalKey = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
    for (const control of expectedFocusOrder) {
      await page.keyboard.press(focusTraversalKey);
      await expect(control).toBeFocused();
      const outline = await control.evaluate((element) => getComputedStyle(element).outlineStyle);
      expect(outline).not.toBe('none');
    }

    const enthusiast = component.getByRole('button', { name: 'Enthusiast' });
    await enthusiast.focus();
    await page.keyboard.press('Enter');
    await expect(enthusiast).toHaveAttribute('aria-pressed', 'true');
    await expect(component.getByTestId('selected-depth')).toHaveValue('ENTHUSIAST');

    await component.getByRole('button', { name: 'General' }).tap();
    await expect(component.getByTestId('selected-depth')).toHaveValue('GENERAL');
    await component.getByRole('radio').first().tap();
    await expect(component.getByTestId('selected-option')).not.toHaveValue('');

    await component.getByRole('textbox', { name: 'Your question' }).fill('  Where   does it rest?  ');
    await component.getByRole('button', { name: 'Ask' }).tap();
    await expect(component.getByTestId('asked-question')).toHaveValue('GENERAL:Where does it rest?');
  });

  test('provides 44x44 CSS-pixel targets for every operable control in normal and failure states', async ({ mount, page }) => {
    let component = await mount(<InteractiveExperienceStory />);
    await expectAllTouchTargets(page);
    await component.unmount();

    component = await mount(<StateExperienceStory stateName="RATE_LIMITED" />);
    await expectAllTouchTargets(page);
  });

  test('reflows representative normal, failure, and recovery routes at 200% without clipping', async ({ mount, page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });

    const components = [
      <InteractiveExperienceStory />,
      <StateExperienceStory stateName="SYNC_FAILED" />,
      <FirstLoadOfflineStory />,
      <EntryRecoveryStory />,
    ];
    for (const story of components) {
      const component = await mount(story);
      await expectReflowWithoutClipping(page, component);
      await expectWcag22Aa(page);
      await component.unmount();
    }
  });

  test('removes motion across normal and dynamic states under reduced-motion preference', async ({ mount, page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let component = await mount(<InteractiveExperienceStory />);
    await expectReducedMotion(page, component);
    await component.unmount();

    component = await mount(<StateExperienceStory stateName="SYNCING" />);
    await expectReducedMotion(page, component);
  });

  test('updates one persistent atomic live region through a real retry and synchronization transition', async ({ mount, page }) => {
    const component = await mount(<LiveRegionTransitionStory />);
    const status = component.getByRole('status');
    await expect(status).toHaveCount(1);
    await expect(status).toHaveAttribute('aria-atomic', 'true');
    await expect(status).toContainText('could not be synchronized');
    await status.evaluate((element) => { element.dataset.identity = 'persistent-live-region'; });

    await component.getByRole('button', { name: 'Try again' }).click();
    await expect(status).toContainText('Synchronizing saved activity');
    await expect(status).toContainText('Saved activity is synchronized');
    await expect(status).toHaveAttribute('data-identity', 'persistent-live-region');
    await expectWcag22Aa(page);
  });

  test('moves focus to the session-ended heading at the mounted exact-expiry transition', async ({ mount }) => {
    const component = await mount(<ExpiryTransitionStory />);
    const question = component.getByRole('textbox', { name: 'Your question' });
    await question.focus();
    await expect(question).toBeFocused();

    const ended = component.getByRole('heading', { level: 1, name: 'Session ended' });
    await expect(ended).toBeVisible({ timeout: 5_000 });
    await expect(ended).toBeFocused();
    await expect(component.getByRole('status')).toHaveAttribute('aria-live', 'assertive');
    await expect(component.getByRole('textbox', { name: 'Your question' })).toHaveCount(0);
  });

  test('passes automated WCAG checks across normal and failure states', async ({ mount, page }) => {
    const stateNames = [
      'IDLE',
      'ANSWER',
      'CONTENT_UNAVAILABLE',
      'RATE_LIMITED',
      'RETRYABLE_FAILURE',
      'SYNCING',
      'SYNCED',
      'SYNC_FAILED',
    ];
    for (const stateName of stateNames) {
      const component = await mount(<StateExperienceStory stateName={stateName} />);
      await expectWcag22Aa(page);
      await component.unmount();
    }

    let component = await mount(<FirstLoadOfflineStory />);
    await expectWcag22Aa(page);
    await component.unmount();
    component = await mount(<EntryRecoveryStory />);
    await expectWcag22Aa(page);
  });
});
