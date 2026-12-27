// Mock icons for testing cloud components
import React from 'react'
import { mock } from 'bun:test'

// Mock the icons module to avoid dependency issues in tests
mock.module('@/app/utils/icons', () => ({
  HardDrive: ({ className }: { className?: string }) => (
    <span data-testid="icon-harddrive" className={className}>📦</span>
  ),
  Wifi: ({ className }: { className?: string }) => (
    <span data-testid="icon-wifi" className={className}>📶</span>
  ),
  FileText: ({ className }: { className?: string }) => (
    <span data-testid="icon-filetext" className={className}>📄</span>
  ),
  Calendar: ({ className }: { className?: string }) => (
    <span data-testid="icon-calendar" className={className}>📅</span>
  ),
  BarChart3: ({ className }: { className?: string }) => (
    <span data-testid="icon-barchart" className={className}>📊</span>
  ),
  // Add other commonly used icons
  ArrowLeft: ({ className }: { className?: string }) => (
    <span data-testid="icon-arrowleft" className={className}>←</span>
  ),
  CreditCard: ({ className }: { className?: string }) => (
    <span data-testid="icon-creditcard" className={className}>💳</span>
  ),
  AlertCircle: ({ className }: { className?: string }) => (
    <span data-testid="icon-alertcircle" className={className}>⚠️</span>
  ),
  RefreshCw: ({ className }: { className?: string }) => (
    <span data-testid="icon-refreshcw" className={className}>🔄</span>
  ),
}))
