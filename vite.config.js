import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        login: resolve(__dirname, 'login-sliding.html'),
        loginClassic: resolve(__dirname, 'login.html'),
        register: resolve(__dirname, 'register.html'),
        owner: resolve(__dirname, 'owner-panel.html'),
        admin: resolve(__dirname, 'admin-panel.html'),
        customer: resolve(__dirname, 'customer-panel.html'),
        driver: resolve(__dirname, 'driver-panel.html'),
        checkout: resolve(__dirname, 'checkout.html'),
        findCars: resolve(__dirname, 'find-cars.html'),
        driverRegister: resolve(__dirname, 'driver-register.html'),
        ownerRegister: resolve(__dirname, 'owner-register.html'),
        invoice: resolve(__dirname, 'invoice.html'),
        services: resolve(__dirname, 'services.html'),
        corporate: resolve(__dirname, 'corporate.html'),
        howItWorks: resolve(__dirname, 'how-it-works.html'),
        forOwners: resolve(__dirname, 'for-owners.html'),
        driveWithUs: resolve(__dirname, 'drive-with-us.html')
      },
      output: {
        entryFileNames: 'assets/[name].[hash].js',
        chunkFileNames: 'assets/[name].[hash].js',
        assetFileNames: 'assets/[name].[hash].[ext]'
      }
    },
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true, // Remove console logs in production
        drop_debugger: true
      },
      format: {
        comments: false // Remove comments
      }
    }
  },
  server: {
    port: 8080,
    proxy: {
      '/api': 'http://localhost:3000'
    }
  }
});
