import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { cleanup, screen, fireEvent } from '@testing-library/react';
import { ProjectList } from '@/app/components/staff/ProjectList';
import { renderComponent } from '../helpers/test-utils';
import type { Project } from '@/app/types';

// Helper to get mock call arguments with proper typing
const getMockCallArg = <T,>(mockFn: ReturnType<typeof mock>, callIndex = 0, argIndex = 0): T =>
    (mockFn.mock.calls as unknown[][])[callIndex]![argIndex] as T;

describe('ProjectList', () => {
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
        course: { id: 1, title: 'Test Course' },
        ...overrides,
    } as Project);

    const mockOnEdit = mock(() => {});
    const mockOnDelete = mock(() => {});

    beforeEach(() => {
        mockOnEdit.mockReset();
        mockOnDelete.mockReset();
    });

    describe('Empty State', () => {
        it('should render empty state when no projects', () => {
            renderComponent(
                <ProjectList projects={[]} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            expect(screen.getByText('No projects yet')).toBeTruthy();
            expect(screen.getByText('Create your first project to start assigning homework to students')).toBeTruthy();
        });

        it('should show file icon in empty state', () => {
            const { container } = renderComponent(
                <ProjectList projects={[]} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            // FileText icon from lucide-react renders as svg
            const svg = container.querySelector('svg');
            expect(svg).toBeTruthy();
        });
    });

    describe('Project Grouping', () => {
        it('should group projects by course title', () => {
            const projects = [
                createProject({ id: 1, title: 'Project 1', course: { id: 1, title: 'Course A' } }),
                createProject({ id: 2, title: 'Project 2', course: { id: 1, title: 'Course A' } }),
                createProject({ id: 3, title: 'Project 3', course: { id: 2, title: 'Course B' } }),
            ];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            expect(screen.getByText('Course A')).toBeTruthy();
            expect(screen.getByText('Course B')).toBeTruthy();
            expect(screen.getByText('Project 1')).toBeTruthy();
            expect(screen.getByText('Project 2')).toBeTruthy();
            expect(screen.getByText('Project 3')).toBeTruthy();
        });

        it('should fall back to "Unknown Course" when course data is missing', () => {
            const projects = [
                createProject({ id: 1, title: 'Orphan Project', course: undefined }),
            ];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            expect(screen.getByText('Unknown Course')).toBeTruthy();
        });
    });

    describe('Project Display', () => {
        it('should display project title', () => {
            const projects = [createProject({ title: 'My Amazing Project' })];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            expect(screen.getByText('My Amazing Project')).toBeTruthy();
        });

        it('should display pass threshold', () => {
            const projects = [createProject({ passThreshold: 85 })];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            expect(screen.getByText(/Pass threshold/)).toBeTruthy();
            expect(screen.getByText(/85/)).toBeTruthy();
        });

        it('should display criteria count', () => {
            const projects = [createProject({
                criterias: [
                    { id: 1, name: 'Category 1', criteria: [
                        { id: 'c1', text: 'Criteria 1' },
                        { id: 'c2', text: 'Criteria 2' }
                    ]},
                    { id: 2, name: 'Category 2', criteria: [
                        { id: 'c3', text: 'Criteria 3' }
                    ]}
                ] as any
            })];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            expect(screen.getByText(/Criteria: 3/)).toBeTruthy();
        });

        it('should handle projects with no criteria (count = 0)', () => {
            const projects = [createProject({ criterias: [] })];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            expect(screen.getByText(/Criteria: 0/)).toBeTruthy();
        });

        it('should handle undefined criterias', () => {
            const projects = [createProject({ criterias: undefined as any })];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            expect(screen.getByText(/Criteria: 0/)).toBeTruthy();
        });

        it('should show position only when > 0', () => {
            const projects = [
                createProject({ id: 1, title: 'Project A', position: 0 }),
                createProject({ id: 2, title: 'Project B', position: 3 }),
            ];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            // Position should be shown for Project B (position 3) but not Project A (position 0)
            expect(screen.getByText(/Position: 3/)).toBeTruthy();
            expect(screen.queryAllByText(/Position: 0/).length).toBe(0);
        });
    });

    describe('Active Status', () => {
        it('should show active badge for active projects', () => {
            const projects = [createProject({ isActive: true })];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            expect(screen.getByText('Active')).toBeTruthy();
        });

        it('should show inactive badge for inactive projects', () => {
            const projects = [createProject({ isActive: false })];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            expect(screen.getByText('Inactive')).toBeTruthy();
        });
    });

    describe('Button Actions', () => {
        it('should call onEdit with project when edit button clicked', () => {
            const project = createProject({ id: 42, title: 'Editable Project' });
            const projects = [project];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            const editButton = screen.getByTitle('Edit project');
            fireEvent.click(editButton);

            expect(mockOnEdit).toHaveBeenCalledTimes(1);
            expect(getMockCallArg<Project>(mockOnEdit)).toEqual(project);
        });

        it('should call onDelete with project when delete button clicked', () => {
            const project = createProject({ id: 123, title: 'Deletable Project' });
            const projects = [project];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            const deleteButton = screen.getByTitle('Delete project');
            fireEvent.click(deleteButton);

            expect(mockOnDelete).toHaveBeenCalledTimes(1);
            expect(getMockCallArg<Project>(mockOnDelete)).toEqual(project);
        });

        it('should render edit and delete buttons for each project', () => {
            const projects = [
                createProject({ id: 1, title: 'Project 1' }),
                createProject({ id: 2, title: 'Project 2' }),
                createProject({ id: 3, title: 'Project 3' }),
            ];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            const editButtons = screen.getAllByTitle('Edit project');
            const deleteButtons = screen.getAllByTitle('Delete project');

            expect(editButtons.length).toBe(3);
            expect(deleteButtons.length).toBe(3);
        });
    });

    describe('Criteria Counting', () => {
        it('should count criteria correctly across multiple categories', () => {
            const projects = [createProject({
                criterias: [
                    { id: 1, name: 'Cat 1', criteria: [{ id: 'a' }, { id: 'b' }] },
                    { id: 2, name: 'Cat 2', criteria: [{ id: 'c' }, { id: 'd' }, { id: 'e' }] },
                    { id: 3, name: 'Cat 3', criteria: [] },
                ] as any
            })];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            // 2 + 3 + 0 = 5 criteria
            expect(screen.getByText(/Criteria: 5/)).toBeTruthy();
        });

        it('should handle categories with undefined criteria array', () => {
            const projects = [createProject({
                criterias: [
                    { id: 1, name: 'Cat 1', criteria: [{ id: 'a' }] },
                    { id: 2, name: 'Cat 2', criteria: undefined },
                ] as any
            })];

            renderComponent(
                <ProjectList projects={projects} onEdit={mockOnEdit} onDelete={mockOnDelete} />
            );

            // 1 + 0 = 1 criteria
            expect(screen.getByText(/Criteria: 1/)).toBeTruthy();
        });
    });
});
