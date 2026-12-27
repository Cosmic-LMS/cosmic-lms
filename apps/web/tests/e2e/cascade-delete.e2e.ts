import { test, expect } from '@playwright/test';
import { createRegisteredTestUser, deleteTestUser } from './helpers';
import { AuthPage } from './pages';
import { CurriculumEditorPage } from './pages/curriculum-editor.page';

test.describe('Cascade Delete Flow', () => {
    let editorPage: CurriculumEditorPage;
    let userEmail: string;
    // Use unique testTimestamp per test to avoid conflicts
    let testTimestamp: number;
    const createdProfessions: string[] = [];

    test.beforeEach(async ({ page }) => {
        testTimestamp = Date.now();
        createdProfessions.length = 0; // Reset for each test
        // Register and Login as admin
        const credentials = await createRegisteredTestUser({ label: 'cascade-test', roles: ['admin'] });
        userEmail = credentials.email;

        const authPage = new AuthPage(page, 'login');
        await authPage.goto();
        await authPage.login(credentials.email, credentials.password, 'staff');

        // Go to Editor
        editorPage = new CurriculumEditorPage(page);
        await editorPage.goto();
        await editorPage.waitForLoad();
    });

    test.afterEach(async () => {
        if (userEmail) {
            await deleteTestUser(userEmail);
        }
    });

    test('should show cascade modal when deleting course with sections', async ({ page }) => {
        const professionTitle = `CascadeProf ${testTimestamp}`;
        const professionSlug = `cascade-prof-${testTimestamp}`;
        const courseTitle = `CascadeCourse ${testTimestamp}`;
        const courseSlug = `cascade-course-${testTimestamp}`;
        const sectionTitle = `CascadeSection ${testTimestamp}`;

        // Create hierarchy: Profession -> Course -> Section
        await editorPage.createProfession(professionTitle, professionSlug);
        await editorPage.createCourse(professionTitle, courseTitle, courseSlug);
        await editorPage.createSection(courseTitle, sectionTitle);

        // Try to delete course - should show cascade modal
        const courseItem = page.getByTestId(`course-item-${courseTitle}`);
        await courseItem.getByTestId('delete-course-button').click();

        // Verify cascade modal appears
        const modal = page.locator('[data-testid="delete-confirm-modal"]');
        await expect(modal).toBeVisible();

        // Verify it shows section count
        await expect(modal.locator('li').first()).toContainText('1');

        // Cancel and verify course still exists
        await editorPage.cancelCascadeDelete();
        await expect(page.getByText(courseTitle)).toBeVisible();

        // Clean up - delete with cascade then delete profession
        await editorPage.deleteCourseWithCascade(courseTitle);
        page.on('dialog', dialog => dialog.accept());
        await editorPage.deleteProfession(professionTitle);
    });

    test('should delete course with cascade when checkbox is checked', async ({ page }) => {
        const professionTitle = `CascadeProf2 ${testTimestamp}`;
        const professionSlug = `cascade-prof2-${testTimestamp}`;
        const courseTitle = `CascadeCourse2 ${testTimestamp}`;
        const courseSlug = `cascade-course2-${testTimestamp}`;
        const sectionTitle = `CascadeSection2 ${testTimestamp}`;
        const lessonTitle = `CascadeLesson2 ${testTimestamp}`;

        // Create hierarchy: Profession -> Course -> Section -> Lesson
        await editorPage.createProfession(professionTitle, professionSlug);
        await editorPage.createCourse(professionTitle, courseTitle, courseSlug);
        await editorPage.createSection(courseTitle, sectionTitle);
        await editorPage.createLesson(sectionTitle, lessonTitle);

        // Delete course with cascade
        await editorPage.deleteCourseWithCascade(courseTitle);

        // Verify course, section, and lesson are all deleted
        await expect(page.getByText(courseTitle)).not.toBeVisible();
        await expect(page.getByText(sectionTitle)).not.toBeVisible();
        await expect(page.getByText(lessonTitle)).not.toBeVisible();

        // Clean up - delete profession
        page.on('dialog', dialog => dialog.accept());
        await editorPage.deleteProfession(professionTitle);
    });

    test('should not allow delete without checking cascade checkbox', async ({ page }) => {
        const professionTitle = `CascadeProf3 ${testTimestamp}`;
        const professionSlug = `cascade-prof3-${testTimestamp}`;
        const courseTitle = `CascadeCourse3 ${testTimestamp}`;
        const courseSlug = `cascade-course3-${testTimestamp}`;
        const sectionTitle = `CascadeSection3 ${testTimestamp}`;

        // Create hierarchy
        await editorPage.createProfession(professionTitle, professionSlug);
        await editorPage.createCourse(professionTitle, courseTitle, courseSlug);
        await editorPage.createSection(courseTitle, sectionTitle);

        // Try to delete course
        const courseItem = page.getByTestId(`course-item-${courseTitle}`);
        await courseItem.getByTestId('delete-course-button').click();

        // Verify modal appears
        const modal = page.locator('[data-testid="delete-confirm-modal"]');
        await expect(modal).toBeVisible();

        // Verify delete button is disabled without checkbox
        const deleteButton = modal.getByRole('button', { name: /delete|удалить/i });
        await expect(deleteButton).toBeDisabled();

        // Check checkbox
        await modal.locator('input[type="checkbox"]').check();

        // Verify delete button is now enabled
        await expect(deleteButton).toBeEnabled();

        // Cancel for cleanup
        await editorPage.cancelCascadeDelete();

        // Clean up - use cascade delete since course has section
        await editorPage.deleteCourseWithCascade(courseTitle);
        page.on('dialog', dialog => dialog.accept());
        await editorPage.deleteProfession(professionTitle);
    });

    test('should delete course without modal when no linked sections', async ({ page }) => {
        const professionTitle = `CascadeProf4 ${testTimestamp}`;
        const professionSlug = `cascade-prof4-${testTimestamp}`;
        const courseTitle = `CascadeCourse4 ${testTimestamp}`;
        const courseSlug = `cascade-course4-${testTimestamp}`;

        // Create hierarchy without sections
        await editorPage.createProfession(professionTitle, professionSlug);
        await editorPage.createCourse(professionTitle, courseTitle, courseSlug);

        // Delete course - should work without modal
        await editorPage.deleteCourse(courseTitle);

        // Verify course is deleted (no modal should appear)
        await expect(page.getByText(courseTitle)).not.toBeVisible();

        // Clean up
        page.on('dialog', dialog => dialog.accept());
        await editorPage.deleteProfession(professionTitle);
    });
});
