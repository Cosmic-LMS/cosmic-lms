import { Page, expect } from '@playwright/test';

export class CurriculumEditorPage {
    readonly page: Page;
    readonly url = '/editor';

    constructor(page: Page) {
        this.page = page;
    }

    async goto() {
        await this.page.goto(this.url);
    }

    async waitForLoad() {
        await expect(this.page.getByTestId('curriculum-editor-title')).toBeVisible();
    }

    // Professions
    async createProfession(title: string, slug: string) {
        await this.page.getByTestId('add-profession-button').click();
        await this.page.getByLabel('Title').fill(title);
        await this.page.getByLabel('Slug').fill(slug);
        await this.page.getByLabel('Description').fill('Test Description');
        await this.page.getByRole('button', { name: 'Save' }).click();
        await expect(this.page.getByText(title)).toBeVisible();
    }

    async editProfession(oldTitle: string, newTitle: string) {
        const professionItem = this.page.getByTestId(`profession-item-${oldTitle}`);
        await professionItem.getByTestId('edit-profession-button').click();
        await this.page.getByLabel('Title').fill(newTitle);
        await this.page.getByRole('button', { name: 'Save' }).click();
        await expect(this.page.getByText(newTitle)).toBeVisible();
    }

    async deleteProfession(title: string) {
        const professionItem = this.page.getByTestId(`profession-item-${title}`);
        await professionItem.getByTestId('delete-profession-button').click();
    }

    // Courses
    async expandProfession(professionTitle: string) {
        await this.page.getByText(professionTitle).click();
    }

    async createCourse(professionTitle: string, title: string, slug: string) {
        await this.expandProfession(professionTitle);
        await this.page.getByRole('button', { name: 'Add Course', exact: true }).click();
        await this.page.getByLabel('Title').fill(title);
        await this.page.getByLabel('Slug').fill(slug);
        await this.page.getByLabel('Description').fill('Test Course Description');
        await this.page.getByRole('button', { name: 'Save' }).click();
        await expect(this.page.getByText(title)).toBeVisible();
    }

    async editCourse(oldTitle: string, newTitle: string) {
        const courseItem = this.page.getByTestId(`course-item-${oldTitle}`);
        await courseItem.getByTestId('edit-course-button').click();
        await this.page.getByLabel('Title').fill(newTitle);
        await this.page.getByRole('button', { name: 'Save' }).click();
        await expect(this.page.getByText(newTitle)).toBeVisible();
    }

    async deleteCourse(title: string) {
        const courseItem = this.page.getByTestId(`course-item-${title}`);
        await courseItem.getByTestId('delete-course-button').click();
    }

    async deleteCourseWithCascade(title: string) {
        const courseItem = this.page.getByTestId(`course-item-${title}`);
        await courseItem.getByTestId('delete-course-button').click();
        
        // Wait for cascade confirmation modal
        const modal = this.page.locator('[data-testid="delete-confirm-modal"]');
        await expect(modal).toBeVisible();
        
        // Check the cascade confirmation checkbox
        await modal.locator('input[type="checkbox"]').check();
        
        // Click delete button
        await modal.getByRole('button', { name: /delete|удалить/i }).click();
        
        // Wait for modal to close
        await expect(modal).not.toBeVisible();
    }

    async cancelCascadeDelete() {
        const modal = this.page.locator('[data-testid="delete-confirm-modal"]');
        await modal.getByRole('button', { name: /cancel|отмена/i }).click();
        await expect(modal).not.toBeVisible();
    }

    async isCascadeModalVisible(): Promise<boolean> {
        const modal = this.page.locator('[data-testid="delete-confirm-modal"]');
        return await modal.isVisible();
    }

    async getCascadeModalInfo(): Promise<{ sectionsCount: string; lessonsCount: string }> {
        const modal = this.page.locator('[data-testid="delete-confirm-modal"]');
        const sectionsText = await modal.locator('li').first().textContent() || '';
        const lessonsText = await modal.locator('li').last().textContent() || '';
        return { sectionsCount: sectionsText, lessonsCount: lessonsText };
    }

    // Sections
    async expandCourse(courseTitle: string) {
        await this.page.getByText(courseTitle).click();
    }

    async createSection(courseTitle: string, title: string) {
        await this.expandCourse(courseTitle);
        await this.page.getByRole('button', { name: 'Add Section', exact: true }).click();
        await this.page.getByLabel('Title').fill(title);
        await this.page.getByRole('button', { name: 'Save' }).click();
        await expect(this.page.getByText(title)).toBeVisible();
    }

    async editSection(oldTitle: string, newTitle: string) {
        const sectionItem = this.page.getByTestId(`section-item-${oldTitle}`);
        await sectionItem.getByTestId('edit-section-button').click();
        await this.page.getByLabel('Title').fill(newTitle);
        await this.page.getByRole('button', { name: 'Save' }).click();
        await expect(this.page.getByText(newTitle)).toBeVisible();
    }

    async deleteSection(title: string) {
        const sectionItem = this.page.getByTestId(`section-item-${title}`);
        await sectionItem.getByTestId('delete-section-button').click();
    }

    // Lessons
    async expandSection(sectionTitle: string) {
        await this.page.getByText(sectionTitle).click();
    }

    async createLesson(sectionTitle: string, title: string) {
        await this.expandSection(sectionTitle);
        await this.page.getByRole('button', { name: 'Add Lesson', exact: true }).click();
        await this.page.getByLabel('Title').fill(title);
        await this.page.getByLabel('Type').selectOption('lesson');
        await this.page.getByRole('button', { name: 'Save' }).click();
        await expect(this.page.getByText(title)).toBeVisible();
    }

    async editLesson(oldTitle: string, newTitle: string) {
        const lessonItem = this.page.getByTestId(`lesson-item-${oldTitle}`);
        await lessonItem.getByTestId('edit-lesson-button').click();
        await this.page.getByLabel('Title').fill(newTitle);
        await this.page.getByRole('button', { name: 'Save' }).click();
        await expect(this.page.getByText(newTitle)).toBeVisible();
    }

    async deleteLesson(title: string) {
        const lessonItem = this.page.getByTestId(`lesson-item-${title}`);
        await lessonItem.getByTestId('delete-lesson-button').click();
    }
}
