import { configureStore } from '@reduxjs/toolkit'
// import authReducer from './slices/authSlice'
import indexReducer from './slices/indexSlice'
import cartReducer from './slices/cartSlice'


export const store = configureStore({
    reducer: {
        // 'auth': authReducer,
        'index': indexReducer,
        'cart': cartReducer
    },
})
