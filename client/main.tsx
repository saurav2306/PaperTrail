import { createRoot } from 'react-dom/client'
import { Operations } from './Operations'
import { Tracking } from './Tracking'
import './styles.css'

const tracking = location.pathname === '/track'
document.title = tracking ? 'Track your order · PaperTrail' : 'Orders · PaperTrail'
createRoot(document.getElementById('root')!).render(tracking ? <Tracking /> : <Operations />)
