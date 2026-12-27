import { test, expect } from '@playwright/test';
import { createRegisteredTestUser, deleteTestUser, loginTestUser, createCurriculumClient } from './helpers';
import { AuthPage, LessonEditorPage } from './pages';

test.describe('Lesson Editor - Content Blocks', () => {
    let lessonEditorPage: LessonEditorPage;
    let userEmail: string;
    let lessonId: number;
    let courseId: number;
    let sectionId: number;
    let adminToken: string;

    test.beforeEach(async ({ page }) => {
        // 1. Register and Login as admin
        const credentials = await createRegisteredTestUser({ label: 'lesson-editor-test', roles: ['admin', 'teacher'] });
        userEmail = credentials.email;

        // Get admin token for API calls
        const loginResponse = await loginTestUser(credentials.email, credentials.password, 'staff');
        adminToken = loginResponse.token;

        // 2. Create test course with lesson via API
        const curriculumClient = createCurriculumClient(adminToken);
        const testData = await curriculumClient.createTestCourseWithContent({
            courseTitle: 'Lesson Editor Test Course',
            lessonTitle: 'Lesson Editor Test Lesson',
        });
        lessonId = testData.lesson.id;
        courseId = testData.course.id;
        sectionId = testData.section.id;

        // 3. Login via UI
        const authPage = new AuthPage(page, 'login');
        await authPage.goto();
        await authPage.login(credentials.email, credentials.password, 'staff');

        // 4. Initialize lesson editor page
        lessonEditorPage = new LessonEditorPage(page);
    });

    test.afterEach(async () => {
        // Cleanup test data
        if (adminToken && courseId) {
            const curriculumClient = createCurriculumClient(adminToken);
            await curriculumClient.cleanupTestCourse(courseId, sectionId, lessonId);
        }
        if (userEmail) {
            await deleteTestUser(userEmail);
        }
    });

    test('should display lesson editor page', async ({ page }) => {
        await lessonEditorPage.goto(lessonId);
        await lessonEditorPage.waitForLoad();

        // Verify page elements (translation: contentBlocks -> "Lesson Content", addBlock -> "Add Block")
        await expect(page.getByText(/lesson content|содержимое урока/i)).toBeVisible();
        await expect(page.getByText(/add block|добавить блок/i)).toBeVisible();
    });

    test('should display add block buttons', async ({ page }) => {
        await lessonEditorPage.goto(lessonId);
        await lessonEditorPage.waitForLoad();

        // Check for all block type buttons using data-testid
        await expect(page.getByTestId('add-text-block')).toBeVisible();
        await expect(page.getByTestId('add-image-block')).toBeVisible();
        await expect(page.getByTestId('add-code-block')).toBeVisible();
        await expect(page.getByTestId('add-test-block')).toBeVisible();
        await expect(page.getByTestId('add-video-block')).toBeVisible();
    });

    test('should add text block', async ({ page }) => {
        await lessonEditorPage.goto(lessonId);
        await lessonEditorPage.waitForLoad();

        // Click add text block button
        await lessonEditorPage.addBlock('text');

        // Verify text block was added
        await expect(page.locator('[data-block-type="text"]').first()).toBeVisible();
    });

    test('should add code block', async ({ page }) => {
        await lessonEditorPage.goto(lessonId);
        await lessonEditorPage.waitForLoad();

        // Click add code block button
        await lessonEditorPage.addBlock('code');

        // Verify code block was added - look for language selector
        await expect(page.locator('select').filter({ hasText: /javascript/i }).first()).toBeVisible();
    });

    test('should add test block', async ({ page }) => {
        await lessonEditorPage.goto(lessonId);
        await lessonEditorPage.waitForLoad();

        // Click add test block button
        await lessonEditorPage.addBlock('test');

        // Verify test block was added - look for test type selector
        await expect(page.locator('select').filter({ hasText: /multiple choice/i }).first()).toBeVisible();
    });

    test('should save content blocks', async ({ page }) => {
        await lessonEditorPage.goto(lessonId);
        await lessonEditorPage.waitForLoad();

        // Add a text block
        await lessonEditorPage.addBlock('text');

        // Click save button
        await lessonEditorPage.save();

        // Verify save was successful (check for success message or no error)
        // The save button should not show error state
        await expect(page.locator('[data-testid="save-error"]')).not.toBeVisible();
    });

    test('should delete content block', async ({ page }) => {
        await lessonEditorPage.goto(lessonId);
        await lessonEditorPage.waitForLoad();

        // Get initial block count BEFORE adding
        const initialBlockCount = await page.locator('[data-block-type]').count();

        // Add a text block
        await lessonEditorPage.addBlock('text');
        
        // Wait for new block to appear
        await expect(page.locator('[data-block-type]')).toHaveCount(initialBlockCount + 1);

        // Set up dialog handler and click delete in parallel
        const blockCount = await page.locator('[data-block-type]').count();
        
        await Promise.all([
            // Wait for dialog and accept it
            page.waitForEvent('dialog').then(dialog => dialog.accept()),
            // Click delete on the LAST block
            lessonEditorPage.deleteBlock(blockCount - 1)
        ]);

        // Wait for block count to return to initial
        await expect(page.locator('[data-block-type]')).toHaveCount(initialBlockCount, { timeout: 5000 });
    });

    test('should navigate back to curriculum editor', async ({ page }) => {
        await lessonEditorPage.goto(lessonId);
        await lessonEditorPage.waitForLoad();

        // Click back button (arrow icon link to /editor)
        await page.locator('a[href="/editor"]').click();

        // Verify navigation to editor
        await expect(page).toHaveURL(/\/editor/);
    });
});

test.describe('Lesson Editor - Block Types', () => {
    let lessonEditorPage: LessonEditorPage;
    let userEmail: string;
    let lessonId: number;
    let courseId: number;
    let sectionId: number;
    let adminToken: string;

    test.beforeEach(async ({ page }) => {
        const credentials = await createRegisteredTestUser({ label: 'block-types-test', roles: ['admin', 'teacher'] });
        userEmail = credentials.email;

        // Get admin token for API calls
        const loginResponse = await loginTestUser(credentials.email, credentials.password, 'staff');
        adminToken = loginResponse.token;

        // Create test course with lesson via API
        const curriculumClient = createCurriculumClient(adminToken);
        const testData = await curriculumClient.createTestCourseWithContent({
            courseTitle: 'Block Types Test Course',
            lessonTitle: 'Block Types Test Lesson',
        });
        lessonId = testData.lesson.id;
        courseId = testData.course.id;
        sectionId = testData.section.id;

        const authPage = new AuthPage(page, 'login');
        await authPage.goto();
        await authPage.login(credentials.email, credentials.password, 'staff');

        lessonEditorPage = new LessonEditorPage(page);
        await lessonEditorPage.goto(lessonId);
        await lessonEditorPage.waitForLoad();
    });

    test.afterEach(async () => {
        // Cleanup test data
        if (adminToken && courseId) {
            const curriculumClient = createCurriculumClient(adminToken);
            await curriculumClient.cleanupTestCourse(courseId, sectionId, lessonId);
        }
        if (userEmail) {
            await deleteTestUser(userEmail);
        }
    });

    test('should add image block with URL', async ({ page }) => {
        await lessonEditorPage.addBlock('image');

        // Fill image URL (placeholder is "Image URL")
        const imageUrlInput = page.getByPlaceholder(/image url/i).first();
        await imageUrlInput.fill('https://example.com/test-image.png');

        // Verify input value
        await expect(imageUrlInput).toHaveValue('https://example.com/test-image.png');
    });

    test('should add video block with URL', async ({ page }) => {
        await lessonEditorPage.addBlock('video');

        // Fill video URL (placeholder is "Video URL")
        const videoUrlInput = page.getByPlaceholder(/video url/i).first();
        await videoUrlInput.fill('https://www.youtube.com/watch?v=test123');

        // Verify input value
        await expect(videoUrlInput).toHaveValue('https://www.youtube.com/watch?v=test123');
    });

    test('should add button block with text', async ({ page }) => {
        await lessonEditorPage.addBlock('button');

        // Find button text input and verify default value
        const buttonInput = page.locator('input[value="Continue"]').first();
        await expect(buttonInput).toBeVisible();
    });

    test('should configure test block options', async ({ page }) => {
        await lessonEditorPage.addBlock('test');

        // Select test type
        const testTypeSelect = page.locator('select').filter({ hasText: /multiple choice/i }).first();
        await testTypeSelect.selectOption('ordering');

        // Verify selection
        await expect(testTypeSelect).toHaveValue('ordering');
    });
});

test.describe('Lesson Editor - Access Control', () => {
    test('should deny access to non-admin users', async ({ page }) => {
        // First create a lesson as admin
        const adminCredentials = await createRegisteredTestUser({ label: 'admin-for-access-test', roles: ['admin', 'teacher'] });
        const adminLoginResponse = await loginTestUser(adminCredentials.email, adminCredentials.password, 'staff');
        const adminToken = adminLoginResponse.token;
        
        const curriculumClient = createCurriculumClient(adminToken);
        const testData = await curriculumClient.createTestCourseWithContent({
            courseTitle: 'Access Control Test Course',
            lessonTitle: 'Access Control Test Lesson',
        });
        const lessonId = testData.lesson.id;

        // Register as student (no admin/teacher role)
        const credentials = await createRegisteredTestUser({ label: 'student-access-test' });

        const authPage = new AuthPage(page, 'login');
        await authPage.goto();
        await authPage.login(credentials.email, credentials.password, 'student');

        // Try to access lesson editor
        await page.goto(`/editor/lesson/${lessonId}`);

        // Should be redirected or show access denied
        await expect(page.getByText(/access denied|forbidden|not authorized/i)).toBeVisible({ timeout: 5000 }).catch(async () => {
            // Or redirected to login/dashboard
            await expect(page).not.toHaveURL(/\/editor\/lesson/);
        });

        // Cleanup
        await curriculumClient.cleanupTestCourse(testData.course.id, testData.section.id, lessonId);
        await deleteTestUser(credentials.email);
        await deleteTestUser(adminCredentials.email);
    });
});
