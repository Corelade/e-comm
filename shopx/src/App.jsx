import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Provider } from 'react-redux'
import './App.css'
import './index.css'
import { store } from './redux/store'
import Home from './pages/home/home'
import Login from './pages/auth/login'
import Register from './pages/auth/register'
import ForgotPasswordPage from './pages/auth/forgot-password'
import ResetPasswordPage from './pages/auth/reset-password'
import BusinessPage from './pages/business/business'
import CreateBusinessPage from './pages/business/create-business'
import PageNotFound from './pages/404_page/404'
import CartPage from './pages/cart/cart'
import AccountPage from './pages/account/account'
import OrderPage from './pages/account/order'
import RefundsPage from './pages/account/refunds'
import ProductPage from './pages/product/product'
import WishlistPage from './pages/wishlist/wishlist'

function App() {
  return (
    <Provider store={store}>
      {/* <BrowserRouter basename="/openmarket"> */}
      <BrowserRouter>
        <Routes>
          <Route path='/' element={<Home />} />
          <Route path='product/:productId' element={<ProductPage />} />
          <Route path='wishlist' element={<WishlistPage />} />
          <Route path='cart' element={<CartPage />} />
          <Route path='account' element={<AccountPage />} />
          <Route path='account/orders/:orderId' element={<OrderPage />} />
          <Route path='account/refunds' element={<RefundsPage />} />
          <Route path='login' element={<Login />} />
          <Route path='register' element={<Register />} />
          <Route path='forgot-password' element={<ForgotPasswordPage />} />
          <Route path='reset-password/:uid/:token' element={<ResetPasswordPage />} />
          <Route path='mystore_admin/create-business' element={<CreateBusinessPage />} />
          <Route path='mystore_admin/:storeName' element={<Navigate to='dashboard' replace />} />
          <Route path='mystore_admin/:storeName/:pageName' element={<BusinessPage />} />
          <Route path='*' element={<PageNotFound />} />
        </Routes>
      </BrowserRouter>
    </Provider>
  )
}

export default App
