import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { cleanup, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProjectFormModal } from '@/app/components/staff/ProjectFormModal';
import { renderComponent } from '../helpers/test-utils';
import type { Project, Course } from '@/app/types';

// Helper to get mock call arguments with proper typing
const getMockCallArg = <T,>(mockFn: ReturnType<typeof mock>, callIndex = 0, argIndex = 0): T =>
    (mockFn.mock.calls as unknown[][])[callIndex]![argIndex] as T;

// Mock the getCourses API
const mockGetCourses = mock(() => Promise.resolve([
    { id: 1, title: 'Course 1' },
    { id: 2, title: 'Course 2' },
]));

mock.module('@/app/api/courses', () => ({
    getCourses: mockGetCourses,
}));

// Mock the MDEditor dynamic import
mock.module('@uiw/react-md-editor', () => ({
    default: ({ value, onChange }: { value: string; onChange: (val: string) => void }) => (
        <textarea
            data-testid="md-editor"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Markdown editor"
        />
    ),
}));

describe('ProjectFormModal', () => {
    const mockOnClose = mock(() => {});
    const mockOnSave = mock(() => Promise.resolve());

    beforeEach(() => {
        mockOnClose.mockReset();
        mockOnSave.mockReset();
        mockGetCourses.mockReset();
        mockGetCourses.mockResolvedValue([
            { id: 1, title: 'Course 1' },
            { id: 2, title: 'Course 2' },
        ] as Course[]);
    });

    afterEach(() => {
        cleanup();
    });

    const createProject = (overrides: Partial<Project> = {}): Project => ({
        id: 1,
        title: 'Test Project',
        description: 'Test description',
        courseId: 1,
        passThreshold: 70,
        position: 0,
        isActive: true,
        criterias: [],
        ...overrides,
    } as Project);

    describe('Modal Visibility', () => {
        it('should not render when isOpen is false', () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={false}
                    project={null}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            expect(screen.queryByText('Create Project')).toBeNull();
        });

        it('should render when isOpen is true', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={null}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByText('Create Project')).toBeTruthy();
            });
        });
    });

    describe('Create vs Edit Mode', () => {
        it('should show "Create Project" title when project is null', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={null}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByText('Create Project')).toBeTruthy();
            });
        });

        it('should show "Edit Project" title when project is provided', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={createProject()}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByText('Edit Project')).toBeTruthy();
            });
        });

        it('should show course selector only for new projects', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={null}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByText(/Course/)).toBeTruthy();
            });
        });

        it('should hide course selector for existing projects', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={createProject()}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                // Course selector should not be present
                expect(screen.queryByText('Select a course')).toBeNull();
            });
        });
    });

    describe('Form Population', () => {
        it('should populate form fields when editing existing project', async () => {
            const project = createProject({
                title: 'Existing Title',
                description: 'Existing Description',
                passThreshold: 85,
                position: 5,
                isActive: false,
            });

            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={project}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByDisplayValue('Existing Title')).toBeTruthy();
            });
        });

        it('should reset form when modal closes and reopens', async () => {
            const { rerender } = renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={createProject({ title: 'First Title' })}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByDisplayValue('First Title')).toBeTruthy();
            });

            // Close and reopen with null project
            rerender(
                <ProjectFormModal
                    isOpen={false}
                    project={null}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            rerender(
                <ProjectFormModal
                    isOpen={true}
                    project={null}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                // Should have empty title field now
                const titleInput = screen.getByPlaceholderText('Enter project title');
                expect((titleInput as HTMLInputElement).value).toBe('');
            });
        });
    });

    describe('Course Loading', () => {
        it('should load courses on mount', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={null}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(mockGetCourses).toHaveBeenCalled();
            });
        });

        it('should display course options after loading', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={null}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByText('Course 1')).toBeTruthy();
                expect(screen.getByText('Course 2')).toBeTruthy();
            });
        });
    });

    describe('Form Validation', () => {
        it('should show error when title is empty on submit', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={null}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByText('Save Project')).toBeTruthy();
            });

            // Try to submit without title
            const saveButton = screen.getByText('Save Project');
            fireEvent.click(saveButton);

            await waitFor(() => {
                expect(screen.getByText('Project title is required')).toBeTruthy();
            });

            expect(mockOnSave).not.toHaveBeenCalled();
        });

        it('should show error when course is not selected for new project', async () => {
            mockGetCourses.mockResolvedValue([]);

            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={null}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByText('Save Project')).toBeTruthy();
            });

            // Enter title but don't select course
            const titleInput = screen.getByPlaceholderText('Enter project title');
            fireEvent.change(titleInput, { target: { value: 'New Project' } });

            const saveButton = screen.getByText('Save Project');
            fireEvent.click(saveButton);

            await waitFor(() => {
                expect(screen.getByText('Please select a course')).toBeTruthy();
            });
        });
    });

    describe('Form Submission', () => {
        it('should call onSave with CreateProjectDto for new project', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={null}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByText('Course 1')).toBeTruthy();
            });

            // Fill form
            const titleInput = screen.getByPlaceholderText('Enter project title');
            fireEvent.change(titleInput, { target: { value: 'New Project' } });

            // Select course
            const courseSelect = screen.getByRole('combobox');
            fireEvent.change(courseSelect, { target: { value: '1' } });

            // Submit
            const saveButton = screen.getByText('Save Project');
            fireEvent.click(saveButton);

            await waitFor(() => {
                expect(mockOnSave).toHaveBeenCalled();
            });

            const savedData = getMockCallArg<Record<string, unknown>>(mockOnSave);
            expect(savedData.courseId).toBe(1);
            expect(savedData.title).toBe('New Project');
        });

        it('should call onSave with UpdateProjectDto for existing project (no courseId)', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={createProject({ title: 'Original' })}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByDisplayValue('Original')).toBeTruthy();
            });

            // Change title
            const titleInput = screen.getByDisplayValue('Original');
            fireEvent.change(titleInput, { target: { value: 'Updated Title' } });

            // Submit
            const saveButton = screen.getByText('Save Project');
            fireEvent.click(saveButton);

            await waitFor(() => {
                expect(mockOnSave).toHaveBeenCalled();
            });

            const savedData = getMockCallArg<Record<string, unknown>>(mockOnSave);
            expect(savedData).not.toHaveProperty('courseId');
            expect(savedData.title).toBe('Updated Title');
        });

        it('should set empty description to undefined', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={createProject({ description: 'Has description' })}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByTestId('md-editor')).toBeTruthy();
            });

            // Clear description
            const mdEditor = screen.getByTestId('md-editor');
            fireEvent.change(mdEditor, { target: { value: '' } });

            // Submit
            const saveButton = screen.getByText('Save Project');
            fireEvent.click(saveButton);

            await waitFor(() => {
                expect(mockOnSave).toHaveBeenCalled();
            });

            const savedData = getMockCallArg<Record<string, unknown>>(mockOnSave);
            expect(savedData.description).toBeUndefined();
        });

        it('should set empty criterias to undefined', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={createProject({ criterias: [] })}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByText('Save Project')).toBeTruthy();
            });

            // Submit
            const saveButton = screen.getByText('Save Project');
            fireEvent.click(saveButton);

            await waitFor(() => {
                expect(mockOnSave).toHaveBeenCalled();
            });

            const savedData = getMockCallArg<Record<string, unknown>>(mockOnSave);
            expect(savedData.criterias).toBeUndefined();
        });
    });

    describe('Loading States', () => {
        it('should disable close button when saving', () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={createProject()}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={true}
                />
            );

            const closeButtons = screen.getAllByRole('button');
            const headerCloseBtn = closeButtons.find(btn =>
                btn.querySelector('svg.lucide-x')
            );

            expect(headerCloseBtn?.hasAttribute('disabled')).toBe(true);
        });

        it('should show loading spinner when saving', () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={createProject()}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={true}
                />
            );

            const saveButton = screen.getByText('Save Project').closest('button');
            // The save button should have a spinner (any lucide svg with animate-spin class)
            const spinner = saveButton?.querySelector('svg.animate-spin');
            expect(spinner).toBeTruthy();
        });
    });

    describe('Pass Threshold Slider', () => {
        it('should update pass threshold on slider change', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={createProject({ passThreshold: 70 })}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByText(/Pass Threshold: 70%/)).toBeTruthy();
            });

            const slider = screen.getByRole('slider');
            fireEvent.change(slider, { target: { value: '85' } });

            expect(screen.getByText(/Pass Threshold: 85%/)).toBeTruthy();
        });
    });

    describe('Active Status Toggle', () => {
        it('should toggle active status when button clicked', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={createProject({ isActive: true })}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByText('Active')).toBeTruthy();
            });

            const statusButton = screen.getByText('Active');
            fireEvent.click(statusButton);

            expect(screen.getByText('Inactive')).toBeTruthy();
        });
    });

    describe('Close Button', () => {
        it('should call onClose when cancel button clicked', async () => {
            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={null}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByText('Cancel')).toBeTruthy();
            });

            const cancelButton = screen.getByText('Cancel');
            fireEvent.click(cancelButton);

            expect(mockOnClose).toHaveBeenCalled();
        });
    });

    describe('Error Display', () => {
        it('should display error from onSave rejection', async () => {
            mockOnSave.mockRejectedValue(new Error('Server error'));

            renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={createProject()}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByText('Save Project')).toBeTruthy();
            });

            const saveButton = screen.getByText('Save Project');
            fireEvent.click(saveButton);

            await waitFor(() => {
                expect(screen.getByText('Server error')).toBeTruthy();
            });
        });

        it('should clear error on form reset', async () => {
            mockOnSave.mockRejectedValueOnce(new Error('First error'));

            const { rerender } = renderComponent(
                <ProjectFormModal
                    isOpen={true}
                    project={createProject()}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.getByText('Save Project')).toBeTruthy();
            });

            // Trigger error
            fireEvent.click(screen.getByText('Save Project'));

            await waitFor(() => {
                expect(screen.getByText('First error')).toBeTruthy();
            });

            // Close and reopen modal
            rerender(
                <ProjectFormModal
                    isOpen={false}
                    project={null}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            rerender(
                <ProjectFormModal
                    isOpen={true}
                    project={null}
                    onClose={mockOnClose}
                    onSave={mockOnSave}
                    isSaving={false}
                />
            );

            await waitFor(() => {
                expect(screen.queryByText('First error')).toBeNull();
            });
        });
    });
});
