import { test, expect } from '@playwright/test';
import { createRegisteredTestUser, deleteTestUser } from './helpers';
import { AuthPage } from './pages';
import { CurriculumEditorPage } from './pages/curriculum-editor.page';

test.describe('Curriculum Editor CRUD Flow', () => {
    let editorPage: CurriculumEditorPage;
    let userEmail: string;

    test.beforeEach(async ({ page }) => {
        // 1. Register and Login
        const credentials = await createRegisteredTestUser({ label: 'editor-test', roles: ['admin'] });
        userEmail = credentials.email;

        const authPage = new AuthPage(page, 'login');
        await authPage.goto();
        await authPage.login(credentials.email, credentials.password, 'staff');

        // 2. Go to Editor
        editorPage = new CurriculumEditorPage(page);
        await editorPage.goto();
        await editorPage.waitForLoad();
    });

    test.afterEach(async () => {
        if (userEmail) {
            await deleteTestUser(userEmail);
        }
    });

    test('should create, update, and delete curriculum entities', async ({ page }) => {
        const timestamp = Date.now();
        const professionTitle = `Prof ${timestamp}`;
        const professionSlug = `prof-${timestamp}`;
        const courseTitle = `Course ${timestamp}`;
        const courseSlug = `course-${timestamp}`;
        const sectionTitle = `Section ${timestamp}`;
        const lessonTitle = `Lesson ${timestamp}`;

        const updatedProfessionTitle = `Prof Updated ${timestamp}`;
        const updatedCourseTitle = `Course Updated ${timestamp}`;
        const updatedSectionTitle = `Section Updated ${timestamp}`;
        const updatedLessonTitle = `Lesson Updated ${timestamp}`;

        // Handle dialogs (confirmations)
        page.on('dialog', dialog => dialog.accept());

        // 1. Create Profession
        await editorPage.createProfession(professionTitle, professionSlug);

        // 2. Create Course
        await editorPage.createCourse(professionTitle, courseTitle, courseSlug);

        // 3. Create Section
        await editorPage.createSection(courseTitle, sectionTitle);

        // 4. Create Lesson
        await editorPage.createLesson(sectionTitle, lessonTitle);

        // 5. Update Lesson
        await editorPage.editLesson(lessonTitle, updatedLessonTitle);

        // 6. Update Section
        await editorPage.editSection(sectionTitle, updatedSectionTitle);

        // 7. Update Course
        await editorPage.editCourse(courseTitle, updatedCourseTitle);

        // 8. Update Profession
        await editorPage.editProfession(professionTitle, updatedProfessionTitle);

        // 9. Delete Lesson
        // Need to expand hierarchy again if it collapsed, but usually it stays open.
        // Assuming it stays open or we re-expand.
        // The POM methods expand before acting, but delete doesn't.
        // Let's ensure visibility.
        await editorPage.deleteLesson(updatedLessonTitle);
        await expect(page.getByText(updatedLessonTitle)).not.toBeVisible();

        // 10. Delete Section
        await editorPage.deleteSection(updatedSectionTitle);
        await expect(page.getByText(updatedSectionTitle)).not.toBeVisible();

        // 11. Delete Course
        await editorPage.deleteCourse(updatedCourseTitle);
        await expect(page.getByText(updatedCourseTitle)).not.toBeVisible();

        // 12. Delete Profession
        await editorPage.deleteProfession(updatedProfessionTitle);
        await expect(page.getByText(updatedProfessionTitle)).not.toBeVisible();
    });
});
