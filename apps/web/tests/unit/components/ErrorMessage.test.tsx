import '../../setup'
import { describe, it, expect } from 'bun:test'
import { render } from '@testing-library/react'
import { ErrorMessage } from '../../../app/components/ErrorMessage'

describe('ErrorMessage', () => {
  it('should not render when message is empty', () => {
    const { container } = render(<ErrorMessage message="" />)
    expect(container.firstChild).toBeNull()
  })

  it('should render error message when provided', () => {
    const { container } = render(<ErrorMessage message="Test error message" />)
    
    const errorMessage = container.textContent
    expect(errorMessage).toContain('Test error message')
  })

  it('should render with error styling', () => {
    const { container } = render(<ErrorMessage message="Error" />)
    const errorDiv = container.querySelector('div')
    
    expect(errorDiv).toBeDefined()
    expect(errorDiv?.className).toContain('bg-red-500')
  })
})

