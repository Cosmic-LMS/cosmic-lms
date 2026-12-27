import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { cleanup, screen, fireEvent, waitFor } from '@testing-library/react';
import { CriteriaEditor } from '@/app/components/staff/CriteriaEditor';
import { renderComponent } from '../helpers/test-utils';
import type { CriteriaCategory, Criteria } from '@/app/types';

// Mock window.confirm
const originalConfirm = global.confirm;

// Helper to get mock call arguments with proper typing
const getMockCallArg = <T,>(mockFn: ReturnType<typeof mock>, callIndex = 0, argIndex = 0): T =>
    (mockFn.mock.calls as unknown[][])[callIndex]![argIndex] as T;

describe('CriteriaEditor', () => {
    const mockOnChange = mock(() => {});

    beforeEach(() => {
        mockOnChange.mockReset();
        global.confirm = mock(() => true);
    });

    afterEach(() => {
        cleanup();
        global.confirm = originalConfirm;
    });

    const createCategory = (overrides: Partial<CriteriaCategory> = {}): CriteriaCategory => ({
        category: 'Test Category',
        criteria: [],
        ...overrides,
    });

    const createCriteria = (overrides: Partial<Criteria> = {}): Criteria => ({
        id: 'c-123',
        text: 'Test Criteria',
        successText: 'Success',
        failText: 'Fail',
        ...overrides,
    });

    describe('Empty State', () => {
        it('should render empty state when no criteria provided', () => {
            renderComponent(
                <CriteriaEditor criterias={[]} onChange={mockOnChange} />
            );

            expect(screen.getByText('No criteria defined. Add categories and criteria to create a grading rubric.')).toBeTruthy();
        });

        it('should show Add Category button in empty state', () => {
            renderComponent(
                <CriteriaEditor criterias={[]} onChange={mockOnChange} />
            );

            expect(screen.getByText('Add Category')).toBeTruthy();
        });
    });

    describe('Rendering Categories', () => {
        it('should render categories correctly', () => {
            const criterias = [
                createCategory({ category: 'Category 1' }),
                createCategory({ category: 'Category 2' }),
            ];

            renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            expect(screen.getByText('Category 1')).toBeTruthy();
            expect(screen.getByText('Category 2')).toBeTruthy();
        });

        it('should show criteria count for each category', () => {
            const criterias = [
                createCategory({
                    category: 'Category with items',
                    criteria: [
                        createCriteria({ id: 'c-1' }),
                        createCriteria({ id: 'c-2' }),
                    ]
                }),
            ];

            renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            expect(screen.getByText('2 items')).toBeTruthy();
        });

        it('should show 0 items for empty category', () => {
            const criterias = [createCategory({ criteria: [] })];

            renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            expect(screen.getByText('0 items')).toBeTruthy();
        });
    });

    describe('Adding Categories', () => {
        it('should call onChange with new category when Add Category clicked', () => {
            renderComponent(
                <CriteriaEditor criterias={[]} onChange={mockOnChange} />
            );

            const addButton = screen.getByText('Add Category');
            fireEvent.click(addButton);

            expect(mockOnChange).toHaveBeenCalledTimes(1);
            const newCriterias = getMockCallArg<CriteriaCategory[]>(mockOnChange);
            expect(newCriterias.length).toBe(1);
            expect(newCriterias[0]!.category).toBe('New Category');
            expect(newCriterias[0]!.criteria).toEqual([]);
        });

        it('should add to existing categories', () => {
            const existing = [createCategory({ category: 'Existing' })];

            renderComponent(
                <CriteriaEditor criterias={existing} onChange={mockOnChange} />
            );

            const addButton = screen.getByText('Add Category');
            fireEvent.click(addButton);

            expect(mockOnChange).toHaveBeenCalledTimes(1);
            const newCriterias = getMockCallArg<CriteriaCategory[]>(mockOnChange);
            expect(newCriterias.length).toBe(2);
            expect(newCriterias[0]!.category).toBe('Existing');
            expect(newCriterias[1]!.category).toBe('New Category');
        });
    });

    describe('Deleting Categories', () => {
        it('should show confirmation dialog before deleting', () => {
            const criterias = [createCategory()];

            const { container } = renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            // Find the category header's delete button (trash2 icon in the header row)
            const categoryHeader = container.querySelector('.bg-slate-800\\/80');
            const deleteButton = categoryHeader?.querySelector('svg.lucide-trash-2')?.closest('button');

            if (deleteButton) {
                fireEvent.click(deleteButton as HTMLElement);
            }

            expect(global.confirm).toHaveBeenCalled();
        });

        it('should not delete when confirmation is cancelled', () => {
            (global.confirm as any).mockReturnValue(false);
            const criterias = [createCategory()];

            const { container } = renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            const categoryHeader = container.querySelector('.bg-slate-800\\/80');
            const deleteButton = categoryHeader?.querySelector('svg.lucide-trash-2')?.closest('button');
            if (deleteButton) {
                fireEvent.click(deleteButton);
            }

            expect(mockOnChange).not.toHaveBeenCalled();
        });

        it('should call onChange with filtered categories when deleted', () => {
            const criterias = [
                createCategory({ category: 'Category 1' }),
                createCategory({ category: 'Category 2' }),
            ];

            const { container } = renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            // Find the first category's delete button in its header
            const categoryHeaders = container.querySelectorAll('.bg-slate-800\\/80');
            const firstCategoryDeleteBtn = categoryHeaders[0]?.querySelector('svg.lucide-trash-2')?.closest('button');

            if (firstCategoryDeleteBtn) {
                fireEvent.click(firstCategoryDeleteBtn);
            }

            expect(mockOnChange).toHaveBeenCalledTimes(1);
            const updatedCriterias = getMockCallArg<CriteriaCategory[]>(mockOnChange);
            expect(updatedCriterias.length).toBe(1);
            expect(updatedCriterias[0]!.category).toBe('Category 2');
        });
    });

    describe('Expand/Collapse', () => {
        it('should expand first category by default', () => {
            const criterias = [
                createCategory({
                    criteria: [createCriteria({ text: 'Visible Criteria' })]
                })
            ];

            renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            // First category should be expanded and show its criteria
            expect(screen.getByText('Visible Criteria')).toBeTruthy();
        });

        it('should toggle category expansion on click', async () => {
            const criterias = [
                createCategory({
                    criteria: [createCriteria({ text: 'Toggleable Criteria' })]
                })
            ];

            const { container } = renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            // Initially expanded
            expect(screen.getByText('Toggleable Criteria')).toBeTruthy();

            // Find and click the chevron toggle button
            const chevronButton = container.querySelector('button svg.lucide-chevron-down')?.closest('button');
            if (chevronButton) {
                fireEvent.click(chevronButton);
            }

            // After collapse, criteria should not be visible
            await waitFor(() => {
                expect(screen.queryByText('Toggleable Criteria')).toBeNull();
            });
        });
    });

    describe('Editing Category Name', () => {
        it('should show edit input when edit button clicked', () => {
            const criterias = [createCategory({ category: 'Editable Category' })];

            const { container } = renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            // Find edit button in the category header (lucide-pen icon)
            const categoryHeader = container.querySelector('.bg-slate-800\\/80');
            const editButton = categoryHeader?.querySelector('svg.lucide-pen')?.closest('button');
            if (editButton) {
                fireEvent.click(editButton);
            }

            // Should show input with current value
            const input = screen.getByDisplayValue('Editable Category');
            expect(input).toBeTruthy();
        });

        it('should save on Enter key', () => {
            const criterias = [createCategory({ category: 'Original Name' })];

            const { container } = renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            // Click edit button
            const categoryHeader = container.querySelector('.bg-slate-800\\/80');
            const editButton = categoryHeader?.querySelector('svg.lucide-pen')?.closest('button');
            if (editButton) {
                fireEvent.click(editButton);
            }

            // Change value and press Enter
            const input = screen.getByDisplayValue('Original Name');
            fireEvent.change(input, { target: { value: 'New Name' } });
            fireEvent.keyDown(input, { key: 'Enter' });

            expect(mockOnChange).toHaveBeenCalled();
            const updated = getMockCallArg<CriteriaCategory[]>(mockOnChange);
            expect(updated[0]!.category).toBe('New Name');
        });

        it('should cancel on Escape key', () => {
            const criterias = [createCategory({ category: 'Original Name' })];

            const { container } = renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            // Click edit button
            const categoryHeader = container.querySelector('.bg-slate-800\\/80');
            const editButton = categoryHeader?.querySelector('svg.lucide-pen')?.closest('button');
            if (editButton) {
                fireEvent.click(editButton);
            }

            // Change value and press Escape
            const input = screen.getByDisplayValue('Original Name');
            fireEvent.change(input, { target: { value: 'New Name' } });
            fireEvent.keyDown(input, { key: 'Escape' });

            // Should not call onChange on escape
            expect(mockOnChange).not.toHaveBeenCalled();
        });

        it('should trim whitespace from category name', () => {
            const criterias = [createCategory({ category: 'Original' })];

            const { container } = renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            const categoryHeader = container.querySelector('.bg-slate-800\\/80');
            const editButton = categoryHeader?.querySelector('svg.lucide-pen')?.closest('button');
            if (editButton) {
                fireEvent.click(editButton);
            }

            const input = screen.getByDisplayValue('Original');
            fireEvent.change(input, { target: { value: '  Trimmed Name  ' } });
            fireEvent.keyDown(input, { key: 'Enter' });

            const updated = getMockCallArg<CriteriaCategory[]>(mockOnChange);
            expect(updated[0]!.category).toBe('Trimmed Name');
        });
    });

    describe('Adding Criteria', () => {
        it('should show Add Criterion button in expanded category', () => {
            const criterias = [createCategory()];

            renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            expect(screen.getByText('Add Criterion')).toBeTruthy();
        });

        it('should add criteria with generated ID when Add Criterion clicked', () => {
            const criterias = [createCategory()];

            renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            const addButton = screen.getByText('Add Criterion');
            fireEvent.click(addButton);

            expect(mockOnChange).toHaveBeenCalledTimes(1);
            const updated = getMockCallArg<CriteriaCategory[]>(mockOnChange);
            expect(updated[0]!.criteria.length).toBe(1);
            expect(updated[0]!.criteria[0]!.id).toMatch(/^c-\d+-[a-z0-9]+$/);
            expect(updated[0]!.criteria[0]!.text).toBe('');
            expect(updated[0]!.criteria[0]!.successText).toBe('');
            expect(updated[0]!.criteria[0]!.failText).toBe('');
        });
    });

    describe('Displaying Criteria', () => {
        it('should display criteria text', () => {
            const criterias = [
                createCategory({
                    criteria: [createCriteria({ text: 'Check code quality' })]
                })
            ];

            renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            expect(screen.getByText('Check code quality')).toBeTruthy();
        });

        it('should show "No text defined" for empty criteria text', () => {
            const criterias = [
                createCategory({
                    criteria: [createCriteria({ text: '' })]
                })
            ];

            renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            expect(screen.getByText('No text defined')).toBeTruthy();
        });

        it('should display success and fail text', () => {
            const criterias = [
                createCategory({
                    criteria: [createCriteria({
                        text: 'Test',
                        successText: 'Great job!',
                        failText: 'Needs work'
                    })]
                })
            ];

            renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            expect(screen.getByText(/Great job!/)).toBeTruthy();
            expect(screen.getByText(/Needs work/)).toBeTruthy();
        });
    });

    describe('Editing Criteria', () => {
        it('should show edit form when criteria edit button clicked', () => {
            const criterias = [
                createCategory({
                    criteria: [createCriteria({ text: 'Editable Criteria' })]
                })
            ];

            const { container } = renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            // Find the criteria container and its edit button (lucide-pen icon)
            const criteriaContainer = container.querySelector('[class*="cosmic-bg-card"]');
            const editButton = criteriaContainer?.querySelector('svg.lucide-pen')?.closest('button');

            if (editButton) {
                fireEvent.click(editButton);
            }

            // Should show the edit form with textarea
            expect(screen.getByPlaceholderText('What should the reviewer check?')).toBeTruthy();
        });

        it('should update criteria text on change', () => {
            const criterias = [
                createCategory({
                    criteria: [createCriteria({ id: 'c-1', text: 'Original' })]
                })
            ];

            const { container } = renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            // Click edit on criteria
            const criteriaContainer = container.querySelector('[class*="cosmic-bg-card"]');
            const editButton = criteriaContainer?.querySelector('svg.lucide-pen')?.closest('button');
            if (editButton) {
                fireEvent.click(editButton);
            }

            // Update the text
            const textarea = screen.getByPlaceholderText('What should the reviewer check?');
            fireEvent.change(textarea, { target: { value: 'Updated text' } });

            expect(mockOnChange).toHaveBeenCalled();
            const lastCall = getMockCallArg<CriteriaCategory[]>(mockOnChange, mockOnChange.mock.calls.length - 1);
            expect(lastCall[0]!.criteria[0]!.text).toBe('Updated text');
        });

        it('should update successText and failText', () => {
            const criterias = [
                createCategory({
                    criteria: [createCriteria({ id: 'c-1', text: 'Test', successText: '', failText: '' })]
                })
            ];

            const { container } = renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            // Click edit on criteria
            const criteriaContainer = container.querySelector('[class*="cosmic-bg-card"]');
            const editButton = criteriaContainer?.querySelector('svg.lucide-pen')?.closest('button');
            if (editButton) {
                fireEvent.click(editButton);
            }

            // Update success text
            const successInput = screen.getByPlaceholderText('What student sees if passed');
            fireEvent.change(successInput, { target: { value: 'Well done!' } });

            // Update fail text
            const failInput = screen.getByPlaceholderText('What student sees if failed');
            fireEvent.change(failInput, { target: { value: 'Try again' } });

            const lastCall = getMockCallArg<CriteriaCategory[]>(mockOnChange, mockOnChange.mock.calls.length - 1);
            expect(lastCall[0]!.criteria[0]!.failText).toBe('Try again');
        });

        it('should close edit mode when Done button clicked', () => {
            const criterias = [
                createCategory({
                    criteria: [createCriteria({ id: 'c-1', text: 'Test' })]
                })
            ];

            const { container } = renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            // Click edit on criteria
            const criteriaContainer = container.querySelector('[class*="cosmic-bg-card"]');
            const editButton = criteriaContainer?.querySelector('svg.lucide-pen')?.closest('button');
            if (editButton) {
                fireEvent.click(editButton);
            }

            // Click Done button
            const doneButton = screen.getByText('Done');
            fireEvent.click(doneButton);

            // Edit form should be closed
            expect(screen.queryByPlaceholderText('What should the reviewer check?')).toBeNull();
        });
    });

    describe('Deleting Criteria', () => {
        it('should call onChange without the deleted criteria', () => {
            const criterias = [
                createCategory({
                    criteria: [
                        createCriteria({ id: 'c-1', text: 'Criteria 1' }),
                        createCriteria({ id: 'c-2', text: 'Criteria 2' }),
                    ]
                })
            ];

            renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            // Find the first criteria's delete button
            const criteriaDiv = screen.getByText('Criteria 1').closest('[class*="cosmic-bg-card"]');
            const deleteButton = criteriaDiv?.querySelector('button svg.lucide-trash-2')?.closest('button');

            if (deleteButton) {
                fireEvent.click(deleteButton);
            }

            expect(mockOnChange).toHaveBeenCalled();
            const updated = getMockCallArg<CriteriaCategory[]>(mockOnChange);
            expect(updated[0]!.criteria.length).toBe(1);
            expect(updated[0]!.criteria[0]!.id).toBe('c-2');
        });
    });

    describe('ID Generation', () => {
        it('should generate unique IDs for new criteria', () => {
            const criterias = [createCategory()];

            renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            // Add multiple criteria
            const addButton = screen.getByText('Add Criterion');
            fireEvent.click(addButton);

            const firstId = getMockCallArg<CriteriaCategory[]>(mockOnChange)[0]!.criteria[0]!.id;

            // Reset and re-render to add another
            mockOnChange.mockReset();
            cleanup();

            renderComponent(
                <CriteriaEditor criterias={[createCategory()]} onChange={mockOnChange} />
            );

            fireEvent.click(screen.getByText('Add Criterion'));
            const secondId = getMockCallArg<CriteriaCategory[]>(mockOnChange)[0]!.criteria[0]!.id;

            // IDs should be different (unique)
            expect(firstId).not.toBe(secondId);
        });

        it('should match expected ID format', () => {
            const criterias = [createCategory()];

            renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            fireEvent.click(screen.getByText('Add Criterion'));

            const id = getMockCallArg<CriteriaCategory[]>(mockOnChange)[0]!.criteria[0]!.id;
            // Format: c-{timestamp}-{random}
            expect(id).toMatch(/^c-\d+-[a-z0-9]+$/);
        });
    });

    describe('Drag and Drop', () => {
        // Note: Full drag-and-drop testing requires simulating DnD events
        // which is complex with dnd-kit. These tests verify the UI elements exist.

        it('should render drag handles for categories', () => {
            const criterias = [createCategory()];

            const { container } = renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            const dragHandle = container.querySelector('svg.lucide-grip-vertical');
            expect(dragHandle).toBeTruthy();
        });

        it('should render drag handles for criteria items', () => {
            const criterias = [
                createCategory({
                    criteria: [createCriteria()]
                })
            ];

            const { container } = renderComponent(
                <CriteriaEditor criterias={criterias} onChange={mockOnChange} />
            );

            // Should have at least 2 drag handles (1 for category, 1 for criteria)
            const dragHandles = container.querySelectorAll('svg.lucide-grip-vertical');
            expect(dragHandles.length).toBeGreaterThanOrEqual(2);
        });
    });
});
