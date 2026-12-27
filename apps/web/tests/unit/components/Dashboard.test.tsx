import { screen, cleanup, fireEvent } from '@testing-library/react'
import { describe, it, expect, afterEach, mock } from 'bun:test'
import { Course, Profession } from '../../../app/types'
import { renderComponent } from '../helpers/test-utils'

// Mock recharts to avoid rendering issues in test environment
mock.module('recharts', () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  AreaChart: () => <div>AreaChart</div>,
  Area: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
}))

// Import Dashboard after mocks are set up
import { Dashboard } from '../../../app/components/dashboard/Dashboard'

describe('Dashboard Component', () => {
  afterEach(() => {
    cleanup()
  })

  const mockCourses: (Course & { totalLessons?: number; completedLessons?: number })[] = [
    {
      id: 1,
      title: 'Active Course',
      slug: 'active-course',
      description: 'Description 1',
      progress: 50,
      professionId: 1,
      position: 1,
      isActive: true,
      isEnrolled: true,
      lastAccessedAt: new Date().toISOString(),
      totalLessons: 10,
      completedLessons: 5,
    },
    {
      id: 2,
      title: 'Completed Course',
      slug: 'completed-course',
      description: 'Description 2',
      progress: 100,
      professionId: 1,
      position: 2,
      isActive: true,
      isEnrolled: true,
      lastAccessedAt: new Date(Date.now() - 86400000).toISOString(),
      totalLessons: 8,
      completedLessons: 8,
    },
    {
      id: 3,
      title: 'Not Started Course',
      slug: 'not-started-course',
      description: 'Description 3',
      progress: 0,
      professionId: 2,
      position: 3,
      isActive: true,
      isEnrolled: true,
      totalLessons: 12,
      completedLessons: 0,
    }
  ]

  const mockOnStartCourse = mock(() => { })
  const mockOnNavigateToLibrary = mock(() => { })
  const mockProfessions: Profession[] = [
    { id: 1, slug: 'web-dev', title: 'Web Development', description: '', position: 1, isActive: true },
    { id: 2, slug: 'design', title: 'Design', description: '', position: 2, isActive: true },
  ]

  it('renders active course with progress bar', () => {
    renderComponent(
      <Dashboard
        courses={mockCourses}
        professions={mockProfessions}
        onStartCourse={mockOnStartCourse}
        onNavigateToLibrary={mockOnNavigateToLibrary}
      />
    )

    // Should show the active course as the hero
    // The hero section has the "Resume Learning" button, so we can check if the title is near it
    // or just check that the title exists in the document (it appears in hero + list)
    const titles = screen.getAllByText('Active Course')
    expect(titles.length).toBeGreaterThan(0)

    // Check for the "In Progress" badge in the hero section
    const inProgressBadges = screen.getAllByText('In Progress')
    expect(inProgressBadges.length).toBeGreaterThan(0)

    // Check for progress text (might appear multiple times, e.g. in hero and list)
    const progressTexts = screen.getAllByText('50%')
    expect(progressTexts.length).toBeGreaterThan(0)

    // Check for Resume button
    const resumeButton = screen.getByText('Resume Learning')
    expect(resumeButton).toBeDefined()

    // Click resume button
    fireEvent.click(resumeButton)
    expect(mockOnStartCourse).toHaveBeenCalledWith(1)
  })

  it('renders empty state when no courses available', () => {
    const noActiveCourses: Course[] = [] // Empty list to trigger empty state

    renderComponent(
      <Dashboard
        courses={noActiveCourses}
        professions={mockProfessions}
        onStartCourse={mockOnStartCourse}
        onNavigateToLibrary={mockOnNavigateToLibrary}
      />
    )

    // StudentNoCoursesEmptyState is shown when courses array is empty
    // May appear in multiple places (hero + course list empty state)
    expect(screen.getAllByText('Courses coming soon').length).toBeGreaterThan(0)
    expect(screen.getAllByText("Once your instructors add learning materials, you'll see them here.").length).toBeGreaterThan(0)
  })

  it('displays correct stats counts', () => {
    const { container } = renderComponent(
      <Dashboard
        courses={mockCourses}
        professions={mockProfessions}
        onStartCourse={mockOnStartCourse}
        onNavigateToLibrary={mockOnNavigateToLibrary}
      />
    )

    // Completed count - look for the stats section specifically
    const statsSection = container.querySelector('.grid.grid-cols-3.gap-3')
    expect(statsSection).toBeDefined()

    if (!statsSection) return // TypeScript guard

    // Find the completed stats within the stats section
    const labels = Array.from(statsSection.querySelectorAll('div.text-\\[10px\\]'))
    const completedLabel = labels.find(label => label.textContent?.trim() === 'Completed')
    expect(completedLabel).toBeDefined()
    const completedValue = completedLabel?.previousElementSibling
    expect(completedValue?.textContent).toBe('1')

    // In Progress count - find the specific In Progress label in stats
    const inProgressLabel = labels.find(label => label.textContent?.trim() === 'In Progress')
    expect(inProgressLabel).toBeDefined()
    const inProgressValue = inProgressLabel?.previousElementSibling
    expect(inProgressValue?.textContent).toBe('1')
  })

  it('prioritizes most recently accessed course', () => {
    const coursesWithDifferentAccess: (Course & { totalLessons?: number; completedLessons?: number })[] = [
      {
        id: 1,
        professionId: 1,
        title: 'Old Active Course',
        description: 'Description 1', // Explicitly required
        position: 1,
        isActive: true,
        isEnrolled: true,
        slug: 'old-active-course',
        progress: 50,
        lastAccessedAt: new Date(Date.now() - 100000).toISOString(),
        totalLessons: 10,
        completedLessons: 5,
      },
      {
        id: 2,
        professionId: 1,
        title: 'New Active Course',
        description: 'Description 1', // Explicitly required
        position: 1,
        isActive: true,
        isEnrolled: true,
        slug: 'new-active-course',
        progress: 50,
        lastAccessedAt: new Date().toISOString(),
        totalLessons: 10,
        completedLessons: 5,
      }
    ]

    renderComponent(
      <Dashboard
        courses={coursesWithDifferentAccess}
        professions={mockProfessions}
        onStartCourse={mockOnStartCourse}
        onNavigateToLibrary={mockOnNavigateToLibrary}
      />
    )

    // Should show the most recent one in the hero section
    // The hero section is distinguishable by the "Resume Learning" button or "In Progress" badge
    // Let's check that "New Active Course" is present
    const newCourseTitles = screen.getAllByText('New Active Course')
    expect(newCourseTitles.length).toBeGreaterThan(0)

    // "Old Active Course" should also be present (in the list), but we want to ensure New is the hero.
    // The hero has the "Resume Learning" button.
    // We can check if the resume button's onClick handler calls with the New Active Course ID (2)
    const resumeButton = screen.getByText('Resume Learning')
    fireEvent.click(resumeButton)
    expect(mockOnStartCourse).toHaveBeenCalledWith(2)
  })
  it('hides hero banner when no courses are enrolled', () => {
    const nonEnrolledCourses: Course[] = [
      {
        id: 1,
        title: 'Available Course',
        slug: 'available-course',
        description: 'Description',
        progress: 0,
        professionId: 1,
        position: 1,
        isActive: true,
        isEnrolled: false,
      }
    ]

    renderComponent(
      <Dashboard
        courses={nonEnrolledCourses}
        professions={mockProfessions}
        onStartCourse={mockOnStartCourse}
        onNavigateToLibrary={mockOnNavigateToLibrary}
      />
    )

    // Should show StudentNoActiveCourseEmptyState instead of the hero banner
    expect(screen.getByText('Your active course will appear here')).toBeDefined()
    expect(screen.queryByText('Resume Learning')).toBeNull()

    // But the course should still be visible in the list
    expect(screen.getByText('Available Course')).toBeDefined()
  })
})
