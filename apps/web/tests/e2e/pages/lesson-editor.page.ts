import { Page, expect } from '@playwright/test';

export class LessonEditorPage {
    readonly page: Page;

    constructor(page: Page) {
        this.page = page;
    }

    async goto(lessonId: number) {
        await this.page.goto(`/editor/lesson/${lessonId}`);
    }

    async waitForLoad() {
        // Wait for lesson content section to be visible (translation key: contentBlocks -> "Lesson Content" in EN)
        await expect(this.page.getByText(/lesson content|содержимое урока/i)).toBeVisible({ timeout: 10000 });
    }

    async addBlock(type: 'text' | 'image' | 'code' | 'test' | 'button' | 'video' | 'task' | 'sql-task' | 'modal') {
        // Use data-testid for precise selection
        const button = this.page.getByTestId(`add-${type}-block`);
        await button.click();
    }

    async deleteBlock(index: number) {
        // Find all delete buttons using data-testid and click the one at the specified index
        const deleteButtons = this.page.getByTestId('delete-block');
        await deleteButtons.nth(index).click();
    }

    async save() {
        const saveButton = this.page.getByRole('button', { name: /save/i });
        await saveButton.click();
        
        // Wait for save to complete (button should not be in loading state)
        await expect(saveButton).not.toBeDisabled({ timeout: 10000 });
    }

    async getBlockCount() {
        return await this.page.locator('[data-block-type]').count();
    }

    async fillTextBlock(index: number, text: string) {
        const textBlocks = this.page.locator('[data-block-type="text"]');
        const textArea = textBlocks.nth(index).locator('textarea, [contenteditable="true"]').first();
        await textArea.fill(text);
    }

    async fillCodeBlock(index: number, code: string, language?: string) {
        const codeBlocks = this.page.locator('[data-block-type="code"]');
        const block = codeBlocks.nth(index);
        
        if (language) {
            const select = block.locator('select').first();
            await select.selectOption(language);
        }
        
        const textArea = block.locator('textarea').first();
        await textArea.fill(code);
    }

    async fillImageBlock(index: number, url: string, alt?: string) {
        const imageBlocks = this.page.locator('[data-block-type="image"]');
        const block = imageBlocks.nth(index);
        
        const urlInput = block.locator('input').first();
        await urlInput.fill(url);
        
        if (alt) {
            const altInput = block.locator('input').nth(1);
            await altInput.fill(alt);
        }
    }

    async fillVideoBlock(index: number, url: string) {
        const videoBlocks = this.page.locator('[data-block-type="video"]');
        const block = videoBlocks.nth(index);
        
        const urlInput = block.locator('input').first();
        await urlInput.fill(url);
    }

    async fillTestBlock(index: number, question: string, options: { text: string; isCorrect: boolean }[]) {
        const testBlocks = this.page.locator('[data-block-type="test"]');
        const block = testBlocks.nth(index);
        
        // Fill question
        const questionInput = block.locator('textarea').first();
        await questionInput.fill(question);
        
        // Fill options
        for (let i = 0; i < options.length; i++) {
            const option = options[i];
            if (!option) continue;
            
            const optionInput = block.locator('input[type="text"]').nth(i);
            await optionInput.fill(option.text);
            
            if (option.isCorrect) {
                const correctButton = block.locator('button').filter({ has: this.page.locator('.rounded-full') }).nth(i);
                await correctButton.click();
            }
        }
    }

    async selectTestType(index: number, type: 'multiple-choice' | 'ordering' | 'matching' | 'fill-in-blanks') {
        const testBlocks = this.page.locator('[data-block-type="test"]');
        const block = testBlocks.nth(index);
        
        const select = block.locator('select').first();
        await select.selectOption(type);
    }

    async goBack() {
        await this.page.getByRole('link', { name: /back/i }).click();
    }
}
