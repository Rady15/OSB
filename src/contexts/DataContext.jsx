import { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { useLanguage } from './LanguageContext';
import { authAPI, servicesAPI, paymentsAPI, reportsAPI, pricingAPI, settingsAPI } from '../services/api';
import { notificationBus } from '../services/notificationBus';

const defaultFolders = [
    {
        id: "saudi-contracting",
        companyName: "الشركة السعودية للمقاولات",
        companyNameEn: "Saudi Contracting Co.",
        email: "ahmad@saudicontracting.com",
        phone: "+966 50 123 4567",
        assignedTo: "staff",
        documents: [
            {
                id: "doc-cr",
                type: "commercialRegister",
                number: "1010459871",
                issueDate: "2021-01-15",
                expiryDate: "2026-06-30",
                status: "verified",
                fileUrl: "cr_copy.pdf",
                renewalRequest: true,
                lastAlertSent: "2026-05-20"
            },
            {
                id: "doc-tax",
                type: "taxCard",
                number: "300054789200003",
                issueDate: "2021-01-20",
                expiryDate: "2026-12-31",
                status: "verified",
                fileUrl: "tax_copy.pdf",
                renewalRequest: false,
                lastAlertSent: null
            },
            {
                id: "doc-muni",
                type: "municipalLicense",
                number: "4201598",
                issueDate: "2023-05-10",
                expiryDate: "2026-05-10",
                status: "verified",
                fileUrl: "muni_copy.pdf",
                renewalRequest: true,
                lastAlertSent: "2026-05-10"
            },
            {
                id: "doc-gosi",
                type: "gosiCertificate",
                number: "98745621",
                issueDate: "2025-01-01",
                expiryDate: "2026-07-15",
                status: "verified",
                fileUrl: "gosi_copy.pdf",
                renewalRequest: false,
                lastAlertSent: null
            }
        ]
    },
    {
        id: "riyadah-tech",
        companyName: "مؤسسة ريادة الأعمال للتقنية",
        companyNameEn: "Riyadah Tech Establishment",
        email: "sara@riyadahtech.com",
        phone: "+966 55 987 6543",
        assignedTo: "staff",
        documents: [
            {
                id: "doc-cr-2",
                type: "commercialRegister",
                number: "2050987456",
                issueDate: "2022-03-01",
                expiryDate: "2027-03-01",
                status: "verified",
                fileUrl: "cr_tech.pdf",
                renewalRequest: false,
                lastAlertSent: null
            },
            {
                id: "doc-tax-2",
                type: "taxCard",
                number: "310065412300003",
                issueDate: "2022-03-05",
                expiryDate: "2027-03-05",
                status: "verified",
                fileUrl: "tax_tech.pdf",
                renewalRequest: false,
                lastAlertSent: null
            },
            {
                id: "doc-muni-2",
                type: "municipalLicense",
                number: "4305897",
                issueDate: "2024-02-15",
                expiryDate: "2026-05-20",
                status: "pendingVerification",
                fileUrl: "muni_tech.pdf",
                renewalRequest: true,
                lastAlertSent: null
            }
        ]
    },
    {
        id: "fresh-food",
        companyName: "شركة الأغذية الطازجة",
        companyNameEn: "Fresh Food Co.",
        email: "mohammad@freshfood.com",
        phone: "+966 54 555 1234",
        assignedTo: "staff2",
        documents: [
            {
                id: "doc-cr-3",
                type: "commercialRegister",
                number: "4030654871",
                issueDate: "2023-08-10",
                expiryDate: "2026-08-10",
                status: "verified",
                fileUrl: "cr_food.pdf",
                renewalRequest: false,
                lastAlertSent: null
            },
            {
                id: "doc-tax-3",
                type: "taxCard",
                number: "302098745600003",
                issueDate: "2023-08-12",
                expiryDate: "2028-08-12",
                status: "verified",
                fileUrl: "tax_food.pdf",
                renewalRequest: false,
                lastAlertSent: null
            }
        ]
    }
];

const DataContext = createContext();

export function DataProvider({ children }) {
    const { user } = useAuth();
    const { t } = useLanguage();

    const normalizeStatus = (status) => {
        const s = String(status || '').toLowerCase().trim();
        if (s === 'pending') return 'underreview';
        return s;
    };

    const toApiStatus = (status) => {
        const s = String(status || '').toLowerCase().trim();
        if (s === 'underreview') return 'pending';
        return s;
    };

    const getStatusColor = (status) => {
        switch (normalizeStatus(status)) {
            case 'completed': return 'success';
            case 'paid': return 'success';
            case 'inprogress': return 'info';
            case 'underreview':
            case 'pending': return 'warning';
            case 'cancelled': return 'danger';
            case 'waitingforpayment': return 'purple';
            default: return 'slate-400';
        }
    };

    // State Initialization
    const [orders, setOrders] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [services, setServices] = useState([]);
    const [customers, setCustomers] = useState([]);
    const [payments, setPayments] = useState([]); // Mock or empty until endpoint provided
    
    // Digital folders state populated from localStorage / default folders
    const [companyFolders, setCompanyFolders] = useState(() => {
        const stored = localStorage.getItem('companyFolders');
        if (stored) {
            try { return JSON.parse(stored); } catch (e) { console.error(e); }
        }
        return defaultFolders;
    });

    useEffect(() => {
        localStorage.setItem('companyFolders', JSON.stringify(companyFolders));
    }, [companyFolders]);
    const [stats, setStats] = useState({
        totalRevenue: 0,
        totalOrders: 0,
        activeOrders: 0,
        totalCustomers: 0
    });
    const [loading, setLoading] = useState(false);

    // Fetch Data
    const fetchData = async () => {
        if (!user) return;

        setLoading(true);
        try {
            const userRole = String(user.role).toLowerCase();
            const isEmployee = userRole === 'staff' || userRole === 'employee';
            const isAdmin = !isEmployee;

            const fetchPromises = [
                isAdmin ? authAPI.getAllUsers() : Promise.resolve({ data: [] }),
                isEmployee ? servicesAPI.getMyRequests() : servicesAPI.getAllRequests(),
                paymentsAPI.getPaymentsStats(),
                pricingAPI.getAllServices()
            ];

            const [usersRes, requestRes, paymentsStatsRes, servicesRes] = await Promise.allSettled(fetchPromises);

            if (usersRes.status === 'fulfilled') {
                // Handle different response structures (array or wrapped in data property)
                const responseData = usersRes.value.data;
                const allUsers = Array.isArray(responseData) ? responseData : (responseData.data || responseData.users || responseData.staff || []);
                
                console.log('AllStaff API Response:', responseData);
                console.log('Processed users array:', allUsers);

                // Define what constitutes an employee/staff role
                const employeeRoles = ['staff', 'employee', 'manager', 'admin', 'Staff', 'Employee', 'Manager', 'Admin'];

                // TEMP: Show all users as employees to debug
                const emps = allUsers.map(u => ({
                    ...u,
                    id: u.userName || u.id,
                    userName: u.userName,
                    name: u.fullName || u.userName || '---',
                    email: u.email,
                    phone: u.phoneNumber || '---',
                    activeTasks: u.activeTasks || 0,
                    completedTasks: u.completedTasks || 0,
                    status: (u.activeTasks > 0) ? 'busy' : 'available',
                    role: (u.role || u.userRole || (u.roles && u.roles[0]) || 'employee').toLowerCase()
                }));

                console.log('Filtered employees:', emps.length, emps);
                
                setEmployees(emps);
            } else {
                console.error("Failed to fetch users:", usersRes.reason);
            }

            // Fetch customers separately (admin only)
            if (isAdmin) {
                try {
                    const customersRes = await authAPI.getAllCustomers();
                    const customersData = customersRes.data;
                    const allCustomers = Array.isArray(customersData) ? customersData : (customersData.data || customersData.customers || customersData.users || []);
                    
                    console.log('Account/all API Response:', customersData);
                    console.log('Processed customers array:', allCustomers);

                    const custs = allCustomers.map(c => ({
                        ...c,
                        id: c.userName || c.id || c.email,
                        userName: c.userName || c.name || '---',
                        name: c.fullName || c.userName || c.name || '---',
                        email: c.email || '---',
                        phone: c.phoneNumber || c.phone || '---',
                        status: c.isActive !== false ? 'active' : 'inactive',
                        totalSpent: c.totalSpent || c.totalOrdersAmount || 0,
                        ordersCount: c.ordersCount || c.totalOrders || 0,
                        createdAt: c.createdAt || c.registrationDate || new Date().toISOString()
                    }));

                    console.log('Processed customers:', custs.length, custs);
                    setCustomers(custs);
                } catch (error) {
                    console.error("Failed to fetch customers:", error);
                    setCustomers([]);
                }
            }

            if (requestRes.status === 'fulfilled') {
                const mappedOrders = requestRes.value.data.map(order => {
                    const normalizedStatus = normalizeStatus(order.status);
                    return {
                        id: order.requestId,
                        customer: order.userId,
                        service: order.serviceType,
                        amount: order.price || 0,
                        price: order.price !== null ? order.price : (t ? t('notSet') : 'قيد التقدير'),
                        status: normalizedStatus,
                        date: new Date(order.createdAt).toLocaleDateString('en-GB'),
                        attachments: order.fileUrls ? order.fileUrls.map(url => ({
                            name: url.split('/').pop(),
                            url: `https://ach.runasp.net${url}`,
                            size: '---'
                        })) : [],
                        serviceDetails: order.serviceDetails || {},
                        assignedTo: order.assignedEmployeeUserId || order.employeeId || null,
                        statusColor: getStatusColor(normalizedStatus)
                    };
                });
                setOrders(mappedOrders);
            }

            if (paymentsStatsRes.status === 'fulfilled') {
                setPayments(paymentsStatsRes.value.data || {});
            } else {
                console.error("Failed to fetch payments stats:", paymentsStatsRes.reason);
            }

            if (servicesRes.status === 'fulfilled') {
                setServices(servicesRes.value.data);
            } else {
                console.error("Failed to fetch services:", servicesRes.reason);
            }

        } catch (error) {
            console.error("Error in fetchData:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (user) {
            fetchData();
        }
    }, [user]);

    // Update stats whenever data changes
    useEffect(() => {
        const totalOrders = orders.length;
        const activeOrders = orders.filter(o =>
            ['pending', 'inprogress', 'waitingforpayment'].includes(o.status?.toLowerCase())
        ).length;
        const totalCustomers = customers.length;
        const totalRevenue = orders
            .filter(o => o.status?.toLowerCase() === 'completed')
            .reduce((sum, o) => sum + (Number(o.amount) || 0), 0);

        setStats({
            totalOrders,
            activeOrders,
            totalCustomers,
            totalRevenue
        });
    }, [orders, customers]);

    // --- Actions ---

    const addEmployee = async (employeeData) => {
        try {
            const res = await authAPI.createEmployee(employeeData);
            // Optimistically update or refetch
            // Using refetch to be safe or append if backend returns full object
            setEmployees(prev => [...prev, res.data]);
            return res.data;
        } catch (error) {
            console.error("Error adding employee:", error);
            throw error;
        }
    };

    const addOrder = (order) => {
        // TODO: Implement API call
        const newOrder = {
            id: `#ORD-${String(orders.length + 1).padStart(3, '0')}`,
            date: new Date().toISOString().split('T')[0],
            status: 'underreview',
            paymentStatus: 'unpaid',
            assignedTo: '',
            description: '',
            ...order
        };
        setOrders([newOrder, ...orders]);
    };

    const updateOrder = async (updatedOrder) => {
        try {
            const oldOrder = orders.find(o => o.id === updatedOrder.requestId || o.id === updatedOrder.id);
            if (!oldOrder) return;

            // Handle Price Change
            if (updatedOrder.price !== oldOrder.amount) {
                await servicesAPI.setPrice(updatedOrder.requestId || updatedOrder.id, updatedOrder.price);
            }

            // Handle Status Change
            if (updatedOrder.status !== oldOrder.status) {
                await servicesAPI.updateRequestStatus(
                    updatedOrder.requestId || updatedOrder.id,
                    toApiStatus(updatedOrder.status)
                );
            }

            // Handle Description (details) Change via add-description endpoint
            const oldDetails = oldOrder.serviceDetails?.details || '';
            const newDetails = updatedOrder.serviceDetails?.details || '';
            if (newDetails !== oldDetails) {
                await servicesAPI.addDescription(updatedOrder.requestId || updatedOrder.id, newDetails);
            }

            // Handle Assignment Change
            if (updatedOrder.assignedEmployeeUserId !== oldOrder.assignedTo) {
                const employeeId = updatedOrder.assignedEmployeeUserId || null;
                if (employeeId) {
                    await servicesAPI.assignRequestToEmployee(updatedOrder.requestId || updatedOrder.id, employeeId);
                }
            }

            // Refetch to ensure we are in sync
            await fetchData();

        } catch (error) {
            console.error("Failed to update order:", error);
            throw error;
        }
    };

    const updateOrderStatus = async (id, status) => {
        try {
            await servicesAPI.updateRequestStatus(id, toApiStatus(status));
            setOrders(orders.map(order => order.id === id ? { ...order, status: normalizeStatus(status) } : order));
        } catch (error) {
            console.error("Failed to update order status:", error);
            throw error;
        }
    };

    const assignTask = async (orderId, employeeId) => {
        try {
            await servicesAPI.assignRequestToEmployee(orderId, employeeId);
            // Refresh data after assignment
            await fetchData();
        } catch (error) {
            console.error("Failed to assign task:", error);
            throw error;
        }
    };

    // Service Actions
    const addService = async (service) => {
        try {
            const res = await pricingAPI.createService(service);
            setServices(prev => [...prev, res.data]);
            return res.data;
        } catch (error) {
            console.error("Error adding service:", error);
            throw error;
        }
    };

    const updateService = async (updatedService) => {
        try {
            await pricingAPI.updateService(updatedService.id, updatedService);
            setServices(prev => prev.map(s => s.id === updatedService.id ? updatedService : s));
        } catch (error) {
            console.error("Error updating service:", error);
            throw error;
        }
    };

    const deleteService = async (id) => {
        try {
            await pricingAPI.deleteService(id);
            setServices(prev => prev.filter(s => s.id !== id));
        } catch (error) {
            console.error("Error deleting service:", error);
            throw error;
        }
    };

    const deleteCustomer = async (id) => {
        try {
            await authAPI.deleteCustomer(id);
            setCustomers(prev => prev.filter(c => c.id !== id));
        } catch (error) {
            console.error("Error deleting customer:", error);
            throw error;
        }
    };

    // --- Company Files Actions ---
    const verifyDocument = (companyId, docId, newStatus) => {
        setCompanyFolders(prev => prev.map(folder => {
            if (folder.id !== companyId) return folder;
            return {
                ...folder,
                documents: folder.documents.map(doc => {
                    if (doc.id !== docId) return doc;
                    return { ...doc, status: newStatus };
                })
            };
        }));
    };

    const updateDocumentExpiry = (companyId, docId, expiryDate) => {
        setCompanyFolders(prev => prev.map(folder => {
            if (folder.id !== companyId) return folder;
            return {
                ...folder,
                documents: folder.documents.map(doc => {
                    if (doc.id !== docId) return doc;
                    return { ...doc, expiryDate, renewalRequest: false };
                })
            };
        }));
    };

    const assignCompanyToEmployee = (companyId, employeeId) => {
        setCompanyFolders(prev => prev.map(folder => {
            if (folder.id !== companyId) return folder;
            return { ...folder, assignedTo: employeeId };
        }));
    };

    const sendMobileNotification = (companyId, docId, message) => {
        setCompanyFolders(prev => prev.map(folder => {
            if (folder.id !== companyId) return folder;
            return {
                ...folder,
                documents: folder.documents.map(doc => {
                    if (doc.id !== docId) return doc;
                    return { ...doc, lastAlertSent: new Date().toISOString().split('T')[0] };
                })
            };
        }));
        
        notificationBus.emit({
            type: 'success',
            title: 'إرسال التنبيه لجوال العميل ناجح',
            message: message || 'تم إرسال إشعار الموبايل بنجاح'
        });
    };

    const addCompanyFolder = (folder) => {
        const newFolder = {
            id: folder.companyNameEn ? folder.companyNameEn.toLowerCase().replace(/[^a-z0-9]/g, '-') : `company-${Date.now()}`,
            documents: [],
            ...folder
        };
        setCompanyFolders(prev => [...prev, newFolder]);
    };

    const addDocumentToFolder = (companyId, doc) => {
        setCompanyFolders(prev => prev.map(folder => {
            if (folder.id !== companyId) return folder;
            return {
                ...folder,
                documents: [
                    ...folder.documents,
                    {
                        id: `doc-${Date.now()}`,
                        status: 'verified',
                        renewalRequest: false,
                        lastAlertSent: null,
                        ...doc
                    }
                ]
            };
        }));
    };

    const deleteCompanyFolder = (companyId) => {
        setCompanyFolders(prev => prev.filter(folder => folder.id !== companyId));
    };

    return (
        <DataContext.Provider value={{
            orders,
            employees,
            services,
            customers,
            payments,
            stats,
            addOrder,
            updateOrder,
            updateOrderStatus,
            assignTask,
            addEmployee,
            deleteCustomer,
            loading, // Expose loading state
            fetchData, // Expose refetch capability
            
            // Company Files Exports
            companyFolders,
            verifyDocument,
            updateDocumentExpiry,
            assignCompanyToEmployee,
            sendMobileNotification,
            addCompanyFolder,
            addDocumentToFolder,
            deleteCompanyFolder
        }}>
            {children}
        </DataContext.Provider>
    );
}

export function useData() {
    return useContext(DataContext);
}
