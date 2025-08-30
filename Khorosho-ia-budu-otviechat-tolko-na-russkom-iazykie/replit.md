# Overview

This is a real-time cryptocurrency arbitrage monitoring system built with a React frontend and Express.js backend. The application tracks price differences between BingX and Gate.io exchanges for cryptocurrency futures trading pairs, identifying potential arbitrage opportunities. It features a cyberpunk-themed interface with live data updates, filtering capabilities, and system monitoring tools.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
- **Framework**: React 18 with TypeScript using Vite as the build tool
- **UI Library**: shadcn/ui components built on Radix UI primitives
- **Styling**: Tailwind CSS with a custom cyberpunk theme using CSS variables
- **State Management**: TanStack Query (React Query) for server state management
- **Routing**: Wouter for lightweight client-side routing
- **Form Handling**: React Hook Form with Zod validation via @hookform/resolvers

## Backend Architecture
- **Runtime**: Node.js with Express.js framework
- **Language**: TypeScript with ES modules
- **API Design**: RESTful endpoints for arbitrage data, statistics, and system control
- **Real-time Updates**: Polling-based system with 1-second intervals for live data
- **Error Handling**: Centralized error middleware with structured error responses
- **Logging**: Custom request/response logging middleware for API monitoring

## Data Storage
- **Primary Database**: PostgreSQL with Neon serverless hosting
- **ORM**: Drizzle ORM with type-safe schema definitions
- **Schema**: Two main tables - arbitrage_data for price comparisons and api_status for exchange monitoring
- **Fallback Storage**: In-memory storage implementation for development/testing
- **Data Validation**: Zod schemas for runtime type checking

## Real-time Data Processing
- **Exchange APIs**: Direct integration with BingX and Gate.io REST APIs
- **Data Comparison**: Real-time price difference calculations and arbitrage percentage computation
- **Monitoring Service**: Background service that continuously fetches and compares exchange data
- **Rate Limiting**: Configurable request intervals to respect exchange API limits

## Security & Configuration
- **Environment Variables**: API keys and database credentials managed through environment configuration
- **CORS**: Configured for development with Vite proxy
- **Input Validation**: Zod schemas for all API inputs and database operations
- **Error Boundaries**: Frontend error handling with toast notifications

# External Dependencies

## Database Services
- **Neon PostgreSQL**: Serverless PostgreSQL database hosting
- **Drizzle Kit**: Database migration and schema management tool

## Cryptocurrency Exchange APIs
- **BingX API**: Futures market data endpoint for price and volume information
- **Gate.io API**: USDT futures tickers for price comparison data
- Both exchanges support public endpoints without authentication for basic market data

## UI/UX Libraries
- **Radix UI**: Comprehensive set of low-level UI primitives for accessibility
- **Lucide React**: Icon library for consistent iconography
- **class-variance-authority**: Utility for creating variant-based component APIs
- **clsx & tailwind-merge**: Conditional CSS class handling

## Development Tools
- **Vite**: Fast build tool with hot module replacement
- **TypeScript**: Static type checking across the entire application
- **ESBuild**: Fast JavaScript bundler for production builds
- **PostCSS**: CSS processing with Tailwind CSS and Autoprefixer

## Monitoring & Analytics
- **TanStack Query DevTools**: Development tools for debugging server state
- **Replit Integration**: Development environment with runtime error overlay
- **Custom Logging**: Request/response logging for API performance monitoring