import { screen, cleanup } from '@testing-library/react'
import { describe, it, expect, afterEach } from 'bun:test'
import { renderComponent } from '../helpers/test-utils'

// Import CourseCard after mocks are set up in test-utils
import { CourseCard } from '../../../app/components/courses/CourseCard'

describe('CourseCard', () => {
    const mockCourse = {
        id: 1,
        title: 'Introduction to React',
        slug: 'intro-react',
        description: 'Learn the basics of React',
        logoUrl: '/images/react.png',
        progress: 50,
        totalLessons: 10,
        completedLessons: 5,
        professionId: 1,
        position: 1,
        isActive: true,
    }

    afterEach(() => {
        cleanup()
    })

    it('renders course title', () => {
        renderComponent(<CourseCard course={mockCourse} onStart={() => { }} />)
        expect(screen.getByText('Introduction to React')).toBeDefined()
    })

    it('renders progress bar with correct width', () => {
        const { container } = renderComponent(<CourseCard course={mockCourse} onStart={() => { }} />)
        // Find the progress bar div (the one with style width)
        const progressBar = container.querySelector('div[style*="width: 50%"]')
        expect(progressBar).not.toBeNull()
    })

    it('renders course image', () => {
        renderComponent(<CourseCard course={mockCourse} onStart={() => { }} />)
        const image = screen.getByRole('img')
        expect(image.getAttribute('src')).toBe('/images/react.png')
        expect(image.getAttribute('alt')).toBe('Introduction to React')
    })
})
