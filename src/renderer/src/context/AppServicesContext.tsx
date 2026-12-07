import React, { createContext, useContext } from 'react'
import type { AppServices } from '@shared/adapters'

const AppServicesContext = createContext<AppServices | null>(null)

export interface AppServicesProviderProps {
  services: AppServices
  children: React.ReactNode
}

export function AppServicesProvider({ services, children }: AppServicesProviderProps) {
  return <AppServicesContext.Provider value={services}>{children}</AppServicesContext.Provider>
}

export function useAppServices(): AppServices {
  const ctx = useContext(AppServicesContext)
  if (!ctx) {
    throw new Error('useAppServices must be used inside an AppServicesProvider.')
  }
  return ctx
}
