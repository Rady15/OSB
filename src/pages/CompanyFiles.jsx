import React, { useState, useMemo } from 'react';
import GlassPanel from '../components/common/GlassPanel';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';

const CompanyFiles = () => {
    const { t } = useLanguage();
    const { isDark } = useTheme();
    const { user } = useAuth();
    const { 
        companyFolders, 
        employees, 
        verifyDocument, 
        updateDocumentExpiry, 
        assignCompanyToEmployee, 
        sendMobileNotification,
        addCompanyFolder,
        addDocumentToFolder
    } = useData();

    // Check if the current user is an employee
    const isEmployee = user?.role === 'employee' || user?.role === 'staff';

    // Filter company folders: employees only see their assigned accounts, admin sees all
    const filteredFolders = useMemo(() => {
        if (isEmployee) {
            return companyFolders.filter(folder => folder.assignedTo === user?.id || folder.assignedTo === user?.userName);
        }
        return companyFolders;
    }, [companyFolders, isEmployee, user]);

    // Active folder selection (default to first filtered folder)
    const [activeCompanyId, setActiveCompanyId] = useState(filteredFolders[0]?.id || '');
    
    // Modal states
    const [isRenewModalOpen, setIsRenewModalOpen] = useState(false);
    const [isAddCompanyModalOpen, setIsAddCompanyModalOpen] = useState(false);
    const [isAddDocModalOpen, setIsAddDocModalOpen] = useState(false);

    // Form inputs
    const [selectedDoc, setSelectedDoc] = useState(null);
    const [renewForm, setRenewForm] = useState({ number: '', expiryDate: '', fileUrl: 'renewed_copy.pdf' });
    const [newCompanyForm, setNewCompanyForm] = useState({ companyName: '', companyNameEn: '', email: '', phone: '', assignedTo: '' });
    const [newDocForm, setNewDocForm] = useState({ type: 'commercialRegister', number: '', issueDate: '', expiryDate: '', fileUrl: 'custom_doc.pdf' });

    // Live Notification Logs (persistent during session)
    const [pushLogs, setPushLogs] = useState([
        { id: 1, companyName: "الشركة السعودية للمقاولات", type: "expiry", docType: "commercialRegister", channel: "Mobile App Push", time: "10:15 AM", status: "delivered" },
        { id: 2, companyName: "مؤسسة ريادة الأعمال", type: "verification", docType: "municipalLicense", channel: "SMS", time: "Yesterday", status: "delivered" }
    ]);

    const activeFolder = useMemo(() => {
        return companyFolders.find(f => f.id === activeCompanyId) || filteredFolders[0];
    }, [companyFolders, activeCompanyId, filteredFolders]);

    // Get specific employee name
    const getEmployeeName = (assignedTo) => {
        if (!assignedTo) return t('unassigned') || 'غير مسند';
        const emp = employees.find(e => e.id === assignedTo || e.userName === assignedTo);
        return emp ? emp.name : assignedTo;
    };

    // Document status calculation helper
    const getDocumentStatus = (expiryDate) => {
        const today = new Date();
        const expiry = new Date(expiryDate);
        const timeDiff = expiry.getTime() - today.getTime();
        const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24));

        if (daysDiff < 0) {
            return { label: t('expiredDocuments') || 'منتهي الصلاحية', color: 'danger', icon: 'cancel' };
        } else if (daysDiff <= 30) {
            return { label: `${t('expiringSoonDocuments') || 'يوشك على الانتهاء'} (${daysDiff} ${t('ago') ? 'days' : 'يوم'})`, color: 'warning', icon: 'error' };
        } else {
            return { label: t('verified') || 'مقبول وساري', color: 'success', icon: 'check_circle' };
        }
    };

    // Calculate Folder Completion stats
    const folderStats = useMemo(() => {
        let total = 0;
        let expired = 0;
        let expiring = 0;
        let active = 0;
        let pendingVerif = 0;

        filteredFolders.forEach(folder => {
            folder.documents.forEach(doc => {
                total++;
                if (doc.status === 'pendingVerification') {
                    pendingVerif++;
                } else {
                    const stat = getDocumentStatus(doc.expiryDate);
                    if (stat.color === 'danger') expired++;
                    else if (stat.color === 'warning') expiring++;
                    else active++;
                }
            });
        });

        return { total, expired, expiring, active, pendingVerif };
    }, [filteredFolders]);

    // Handlers
    const handleVerify = (companyId, docId, status) => {
        verifyDocument(companyId, docId, status);
        
        // Log notification to list
        const logMsg = status === 'verified' ? 'تم اعتماد الوثيقة بنجاح' : 'تم إرجاع الوثيقة وتنبيه العميل لتعديلها';
        const newLog = {
            id: Date.now(),
            companyName: activeFolder.companyName,
            type: status === 'verified' ? 'verification' : 'rejection',
            docType: selectedDoc?.type || 'document',
            channel: 'Mobile App Push',
            time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
            status: 'delivered'
        };
        setPushLogs(prev => [newLog, ...prev]);
    };

    const handleSendAlert = (companyId, doc) => {
        const docName = t(doc.type) || doc.type;
        const msg = `تنبيه: وثيقة ${docName} للشركة تنتهي في تاريخ ${doc.expiryDate}. يرجى تأكيد طلب التجديد وتخليص الرسوم عبر الجوال.`;
        sendMobileNotification(companyId, doc.id, msg);

        // Add log
        const newLog = {
            id: Date.now(),
            companyName: activeFolder.companyName,
            type: "expiry_alert",
            docType: doc.type,
            channel: "Mobile App Push",
            time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
            status: "delivered"
        };
        setPushLogs(prev => [newLog, ...prev]);
    };

    const handleOpenRenewModal = (doc) => {
        setSelectedDoc(doc);
        setRenewForm({ number: doc.number, expiryDate: doc.expiryDate, fileUrl: 'renewed_' + doc.fileUrl });
        setIsRenewModalOpen(true);
    };

    const handleRenewSubmit = (e) => {
        e.preventDefault();
        if (!renewForm.number || !renewForm.expiryDate) return;

        updateDocumentExpiry(activeFolder.id, selectedDoc.id, renewForm.expiryDate);
        verifyDocument(activeFolder.id, selectedDoc.id, 'verified');

        // Success notification
        sendMobileNotification(activeFolder.id, selectedDoc.id, `تم بنجاح تخليص وتجديد وثيقة ${t(selectedDoc.type)} ورقمها الجديد هو ${renewForm.number}`);

        setIsRenewModalOpen(false);
    };

    const handleCreateCompany = (e) => {
        e.preventDefault();
        if (!newCompanyForm.companyName || !newCompanyForm.email) return;

        addCompanyFolder(newCompanyForm);
        setNewCompanyForm({ companyName: '', companyNameEn: '', email: '', phone: '', assignedTo: '' });
        setIsAddCompanyModalOpen(false);
    };

    const handleCreateDoc = (e) => {
        e.preventDefault();
        if (!newDocForm.number || !newDocForm.expiryDate) return;

        addDocumentToFolder(activeFolder.id, newDocForm);
        setNewDocForm({ type: 'commercialRegister', number: '', issueDate: '', expiryDate: '', fileUrl: 'custom_doc.pdf' });
        setIsAddDocModalOpen(false);
    };

    const translateDocType = (type) => {
        switch (type) {
            case 'commercialRegister': return t('commercialRegister') || 'السجل التجاري';
            case 'taxCard': return t('taxCard') || 'الرقم الضريبي';
            case 'municipalLicense': return t('municipalLicense') || 'رخصة البلدية';
            case 'chamberCommerce': return t('chamberCommerce') || 'الغرفة التجارية';
            case 'gosiCertificate': return t('gosiCertificate') || 'شهادة التأمينات الاجتماعية';
            case 'civilDefense': return t('civilDefense') || 'رخصة الدفاع المدني';
            default: return type;
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
            {/* Header Area */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className={`text-xl font-bold ${isDark ? 'text-white' : 'text-slate-800'}`}>
                        {isEmployee ? t('myAssignedCompanies') || 'ملفات وثائق الشركات الموكلة لي' : t('companyFolders') || 'مجلدات ووثائق الشركات الموحدة'}
                    </h2>
                    <p className={`text-sm mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {t('companyFilesDesc') || 'مراجعة وتخليص الملفات والوثائق الرسمية المرفوعة من تطبيق الجوال للعملاء'}
                    </p>
                </div>
                {!isEmployee && (
                    <button
                        onClick={() => setIsAddCompanyModalOpen(true)}
                        className="px-4 py-2 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary-dark transition-all shadow-glow flex items-center gap-2"
                    >
                        <span className="material-symbols-outlined text-lg">add_business</span>
                        {t('addCustomer') || 'إضافة شركة عميلة جديدة'}
                    </button>
                )}
            </div>

            {/* Metrics cards grid */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-6">
                <GlassPanel className="p-4 flex flex-col gap-2 group" hoverEffect>
                    <div className="p-2 w-10 h-10 rounded-lg bg-primary/20 text-primary flex items-center justify-center">
                        <span className="material-symbols-outlined">folder_shared</span>
                    </div>
                    <div>
                        <p className={`text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t('totalManagedCompanies') || 'الشركات المدارة'}</p>
                        <h3 className={`text-xl font-bold font-numbers ${isDark ? 'text-white' : 'text-slate-800'}`}>{filteredFolders.length}</h3>
                    </div>
                </GlassPanel>

                <GlassPanel className="p-4 flex flex-col gap-2 group" hoverEffect>
                    <div className="p-2 w-10 h-10 rounded-lg bg-success/20 text-success flex items-center justify-center">
                        <span className="material-symbols-outlined">check_circle</span>
                    </div>
                    <div>
                        <p className={`text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t('activeDocuments') || 'وثائق سارية'}</p>
                        <h3 className={`text-xl font-bold font-numbers text-success`}>{folderStats.active}</h3>
                    </div>
                </GlassPanel>

                <GlassPanel className="p-4 flex flex-col gap-2 group" hoverEffect>
                    <div className="p-2 w-10 h-10 rounded-lg bg-warning/20 text-warning flex items-center justify-center">
                        <span className="material-symbols-outlined">hourglass_empty</span>
                    </div>
                    <div>
                        <p className={`text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t('expiringSoonDocuments') || 'توشك على الانتهاء'}</p>
                        <h3 className={`text-xl font-bold font-numbers text-warning`}>{folderStats.expiring}</h3>
                    </div>
                </GlassPanel>

                <GlassPanel className="p-4 flex flex-col gap-2 group" hoverEffect>
                    <div className="p-2 w-10 h-10 rounded-lg bg-danger/20 text-danger flex items-center justify-center">
                        <span className="material-symbols-outlined">report</span>
                    </div>
                    <div>
                        <p className={`text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t('expiredDocuments') || 'وثائق منتهية'}</p>
                        <h3 className={`text-xl font-bold font-numbers text-danger`}>{folderStats.expired}</h3>
                    </div>
                </GlassPanel>

                <GlassPanel className="p-4 flex flex-col gap-2 group" hoverEffect>
                    <div className="p-2 w-10 h-10 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center">
                        <span className="material-symbols-outlined">assignment_late</span>
                    </div>
                    <div>
                        <p className={`text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t('pendingVerification') || 'معلق المراجعة'}</p>
                        <h3 className={`text-xl font-bold font-numbers text-blue-400`}>{folderStats.pendingVerif}</h3>
                    </div>
                </GlassPanel>
            </div>

            {/* Split layout: Directory / Active corporate folder */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* 1. Directory of companies */}
                <div className="lg:col-span-1 space-y-4">
                    <h3 className={`text-lg font-bold px-1 ${isDark ? 'text-white' : 'text-slate-800'}`}>
                        {t('customersList') || 'الشركات والملفات'}
                    </h3>
                    <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                        {filteredFolders.map(folder => {
                            const isActive = activeCompanyId === folder.id;
                            const hasExpired = folder.documents.some(d => getDocumentStatus(d.expiryDate).color === 'danger');
                            const hasExpiring = folder.documents.some(d => getDocumentStatus(d.expiryDate).color === 'warning');
                            const hasRenewalRequest = folder.documents.some(d => d.renewalRequest);

                            return (
                                <GlassPanel
                                    key={folder.id}
                                    onClick={() => setActiveCompanyId(folder.id)}
                                    className={`p-4 cursor-pointer transition-all border text-right relative group ${
                                        isActive 
                                            ? 'border-primary bg-primary/10 shadow-glow' 
                                            : isDark ? 'border-glass-border hover:border-slate-700' : 'border-slate-200 hover:border-slate-300'
                                    }`}
                                >
                                    {/* Action alerts indicators */}
                                    <div className="absolute top-4 left-4 flex gap-1">
                                        {hasRenewalRequest && (
                                            <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" title="طلب تجديد معلق"></span>
                                        )}
                                        {hasExpired && (
                                            <span className="w-2.5 h-2.5 rounded-full bg-danger" title="وثيقة منتهية الصلاحية"></span>
                                        )}
                                        {hasExpiring && !hasExpired && (
                                            <span className="w-2.5 h-2.5 rounded-full bg-warning" title="وثيقة توشك على الانتهاء"></span>
                                        )}
                                    </div>

                                    <h4 className={`font-bold text-base group-hover:text-primary transition-colors ${isDark ? 'text-white' : 'text-slate-800'}`}>
                                        {folder.companyName}
                                    </h4>
                                    <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                        {folder.companyNameEn}
                                    </p>

                                    <div className="flex justify-between items-center mt-4 pt-3 border-t border-glass-border/30 text-xs">
                                        <span className={`px-2 py-0.5 rounded-full bg-slate-500/10 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                                            {folder.documents.length} {t('documentsCount') || 'وثائق'}
                                        </span>
                                        <span className="text-[11px] font-medium text-slate-400">
                                            {t('assignedTo')}: <strong className="text-primary">{getEmployeeName(folder.assignedTo)}</strong>
                                        </span>
                                    </div>
                                </GlassPanel>
                            );
                        })}

                        {filteredFolders.length === 0 && (
                            <GlassPanel className="p-8 text-center text-slate-400 text-sm">
                                {t('noData') || 'لا توجد شركات مسندة إليك حالياً'}
                            </GlassPanel>
                        )}
                    </div>
                </div>

                {/* 2. Active corporate folder detailed view */}
                <div className="lg:col-span-2 space-y-6">
                    {activeFolder ? (
                        <>
                            {/* Active Company Profile Header */}
                            <GlassPanel className="p-6">
                                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 text-right">
                                    <div>
                                        <div className="flex items-center gap-3">
                                            <h3 className={`text-xl font-bold ${isDark ? 'text-white' : 'text-slate-800'}`}>
                                                {activeFolder.companyName}
                                            </h3>
                                            <span className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 text-xs font-medium border border-blue-500/20">
                                                {t('uploadedFromMobile') || 'ملف رقمي موحد'}
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap gap-4 mt-2 text-xs font-mono text-slate-400">
                                            <span>Email: {activeFolder.email}</span>
                                            <span>Phone: {activeFolder.phone}</span>
                                        </div>
                                    </div>

                                    {/* Assignment details (Admin only can reassign) */}
                                    <div className="w-full md:w-auto flex items-center gap-2 border-t md:border-t-0 pt-3 md:pt-0">
                                        <span className="text-xs text-slate-400 shrink-0">{t('assignedEmployee') || 'المعقب المسؤول'}:</span>
                                        {isEmployee ? (
                                            <span className="px-3 py-1 bg-primary/20 text-primary border border-primary/20 rounded-xl text-xs font-bold">
                                                {getEmployeeName(activeFolder.assignedTo)}
                                            </span>
                                        ) : (
                                            <select
                                                value={activeFolder.assignedTo || ''}
                                                onChange={(e) => assignCompanyToEmployee(activeFolder.id, e.target.value)}
                                                className={`px-3 py-1.5 border rounded-xl text-xs font-medium outline-none ${isDark ? 'bg-background-dark border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}
                                            >
                                                <option value="">{t('unassigned') || 'غير مسند (عام)'}</option>
                                                {employees.map(emp => (
                                                    <option key={emp.id} value={emp.id}>{emp.name}</option>
                                                ))}
                                            </select>
                                        )}
                                    </div>
                                </div>
                            </GlassPanel>

                            {/* List of documents in folder */}
                            <div className="space-y-4">
                                <div className="flex justify-between items-center px-1">
                                    <h4 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-800'}`}>
                                        {t('allFiles') || 'ملفات وثائق الشركة المرفوعة من الجوال'}
                                    </h4>
                                    <button 
                                        onClick={() => setIsAddDocModalOpen(true)}
                                        className="px-3 py-1.5 bg-slate-500/10 text-slate-300 border border-slate-500/20 hover:bg-slate-500/20 rounded-xl text-xs font-medium transition-all"
                                    >
                                        + إضافة وثيقة رسمية
                                    </button>
                                </div>

                                <div className="space-y-4">
                                    {activeFolder.documents.map(doc => {
                                        const expiryStat = doc.status === 'pendingVerification' 
                                            ? { label: t('pendingVerification'), color: 'info', icon: 'hourglass_empty' }
                                            : getDocumentStatus(doc.expiryDate);

                                        return (
                                            <GlassPanel key={doc.id} className="p-5 text-right relative overflow-hidden group">
                                                {/* Card Side Border Indicator */}
                                                <div className={`absolute top-0 right-0 bottom-0 w-1.5 bg-${expiryStat.color}`}></div>

                                                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pr-3">
                                                    <div>
                                                        <div className="flex items-center gap-3">
                                                            <h5 className={`font-bold text-base ${isDark ? 'text-white' : 'text-slate-800'}`}>
                                                                {translateDocType(doc.type)}
                                                            </h5>
                                                            <span className={`px-2 py-0.5 rounded-full bg-${expiryStat.color}/10 border border-${expiryStat.color}/20 text-${expiryStat.color} text-xs font-medium flex items-center gap-1`}>
                                                                <span className="material-symbols-outlined text-[14px]">{expiryStat.icon}</span>
                                                                {expiryStat.label}
                                                            </span>
                                                            {doc.renewalRequest && (
                                                                <span className="px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-bold animate-pulse">
                                                                    {t('renewalRequest') || 'طلب تجديد معلق'}
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 mt-3 text-xs text-slate-400">
                                                            <div>
                                                                <span>{t('documentNumber') || 'رقم الوثيقة'}:</span>
                                                                <p className={`font-mono font-bold mt-0.5 ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>{doc.number}</p>
                                                            </div>
                                                            <div>
                                                                <span>{t('issueDate') || 'تاريخ الإصدار'}:</span>
                                                                <p className="font-numbers mt-0.5">{doc.issueDate || '---'}</p>
                                                            </div>
                                                            <div>
                                                                <span>{t('expiryDate') || 'تاريخ الانتهاء'}:</span>
                                                                <p className={`font-numbers font-bold mt-0.5 ${expiryStat.color === 'danger' ? 'text-danger' : isDark ? 'text-slate-200' : 'text-slate-700'}`}>{doc.expiryDate}</p>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Document Specific Actions */}
                                                    <div className="flex flex-wrap gap-2 w-full md:w-auto border-t md:border-t-0 pt-3 md:pt-0">
                                                        {doc.status === 'pendingVerification' ? (
                                                            <>
                                                                <button
                                                                    onClick={() => handleVerify(activeFolder.id, doc.id, 'verified')}
                                                                    className="px-3 py-1.5 bg-success text-white hover:bg-success-dark text-xs font-medium rounded-lg transition-colors flex items-center gap-1"
                                                                >
                                                                    <span className="material-symbols-outlined text-sm">check</span>
                                                                    {t('confirmVerification') || 'اعتماد الوثيقة'}
                                                                </button>
                                                                <button
                                                                    onClick={() => handleVerify(activeFolder.id, doc.id, 'rejected')}
                                                                    className="px-3 py-1.5 bg-danger/20 text-danger hover:bg-danger/30 text-xs font-medium rounded-lg transition-colors"
                                                                >
                                                                    {t('requestReupload') || 'طلب إعادة رفع'}
                                                                </button>
                                                            </>
                                                        ) : (
                                                            <>
                                                                {/* Renew action to simulate finishing the document clearance */}
                                                                <button
                                                                    onClick={() => handleOpenRenewModal(doc)}
                                                                    className="px-3 py-1.5 bg-primary text-white hover:bg-primary-dark text-xs font-medium rounded-lg transition-colors flex items-center gap-1"
                                                                >
                                                                    <span className="material-symbols-outlined text-sm">cached</span>
                                                                    تحديث وتجديد الوثيقة
                                                                </button>
                                                                {/* Send Expiry Reminder Push notification directly to Mobile app */}
                                                                {(expiryStat.color === 'danger' || expiryStat.color === 'warning') && (
                                                                    <button
                                                                        onClick={() => handleSendAlert(activeFolder.id, doc)}
                                                                        className="px-3 py-1.5 bg-warning text-slate-800 hover:bg-warning-dark text-xs font-medium rounded-lg transition-colors flex items-center gap-1"
                                                                    >
                                                                        <span className="material-symbols-outlined text-sm">notifications_active</span>
                                                                        {t('sendExpiryNotification') || 'تنبيه العميل بالجوال'}
                                                                    </button>
                                                                )}
                                                            </>
                                                        )}
                                                        
                                                        {/* Document copy view */}
                                                        <a
                                                            href="#"
                                                            onClick={(e) => { e.preventDefault(); alert("معاينة الوثيقة المرفوعة عبر تطبيق الجوال: \nاسم الملف: " + doc.fileUrl); }}
                                                            className={`px-3 py-1.5 border rounded-lg text-xs font-medium transition-all ${isDark ? 'border-glass-border text-slate-300 hover:bg-white/5' : 'border-slate-200 text-slate-600 hover:bg-slate-50'} flex items-center gap-1`}
                                                        >
                                                            <span className="material-symbols-outlined text-sm">visibility</span>
                                                            {t('viewUploadedFile') || 'معاينة المرفق'}
                                                        </a>
                                                    </div>
                                                </div>
                                            </GlassPanel>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Client Push notification live log */}
                            <GlassPanel className="p-6">
                                <h4 className={`text-base font-bold mb-4 ${isDark ? 'text-white' : 'text-slate-800'}`}>
                                    <span className="material-symbols-outlined text-sm align-middle ml-1">history</span>
                                    سجل تنبيهات تطبيق الجوال والـ SMS للعملاء (Mobile App Alerts History)
                                </h4>
                                <div className="space-y-3 max-h-[160px] overflow-y-auto pr-1">
                                    {pushLogs.map(log => (
                                        <div key={log.id} className="flex justify-between items-center text-xs p-3 rounded-lg bg-glass-border/10 border border-glass-border/30 text-right">
                                            <div>
                                                <span className={`px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 ml-2 font-bold`}>{log.channel}</span>
                                                <strong className={isDark ? 'text-slate-200' : 'text-slate-700'}>{log.companyName}</strong>
                                                <span className="text-slate-400"> - تم إرسال تنبيه انتهاء ({translateDocType(log.docType)})</span>
                                            </div>
                                            <span className="text-slate-500 font-numbers">{log.time}</span>
                                        </div>
                                    ))}
                                </div>
                            </GlassPanel>
                        </>
                    ) : (
                        <GlassPanel className="p-12 text-center text-slate-400 text-sm">
                            الرجاء اختيار شركة من القائمة لعرض وثائقها المرفوعة
                        </GlassPanel>
                    )}
                </div>
            </div>

            {/* Modal 1: Document Renewal / updates */}
            {isRenewModalOpen && selectedDoc && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsRenewModalOpen(false)}></div>
                    <div className={`relative border rounded-2xl p-6 w-full max-w-md shadow-2xl animate-in fade-in zoom-in-95 duration-200 text-right ${isDark ? 'bg-[#1e293b] border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}>
                        <h3 className="text-lg font-bold mb-4">
                            تحديث وإصدار تجديد وثيقة: {translateDocType(selectedDoc.type)}
                        </h3>
                        <p className="text-xs text-slate-400 mb-6">
                            قم بإدخال بيانات الوثيقة المجددة الجديدة بعد إنهائها وتخليصها حكومياً. سيتم تحديث مجلد العميل على تطبيق الجوال فوراً.
                        </p>

                        <form onSubmit={handleRenewSubmit} className="space-y-4">
                            <div>
                                <label className="block text-sm mb-2">رقم الوثيقة الجديد (New Document Number)</label>
                                <input
                                    type="text"
                                    required
                                    value={renewForm.number}
                                    onChange={(e) => setRenewForm({ ...renewForm, number: e.target.value })}
                                    className={`w-full px-4 py-3 border rounded-xl text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none ${isDark ? 'bg-background-dark border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}
                                />
                            </div>

                            <div>
                                <label className="block text-sm mb-2">تاريخ الانتهاء الجديد (New Expiry Date)</label>
                                <input
                                    type="date"
                                    required
                                    value={renewForm.expiryDate}
                                    onChange={(e) => setRenewForm({ ...renewForm, expiryDate: e.target.value })}
                                    className={`w-full px-4 py-3 border rounded-xl text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none ${isDark ? 'bg-background-dark border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}
                                />
                            </div>

                            <div>
                                <label className="block text-sm mb-2">نسخة المستند المجدد (Renewed Copy Simulation)</label>
                                <input
                                    type="text"
                                    disabled
                                    value={renewForm.fileUrl}
                                    className={`w-full px-4 py-3 border rounded-xl text-sm opacity-60 ${isDark ? 'bg-background-dark border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}
                                />
                            </div>

                            <div className="flex gap-3 pt-2">
                                <button type="submit" className="flex-1 px-4 py-3 bg-success text-white rounded-xl text-sm font-medium hover:bg-success-dark transition-all">
                                    تحديث وإكمال التجديد
                                </button>
                                <button type="button" onClick={() => setIsRenewModalOpen(false)} className={`flex-1 px-4 py-3 rounded-xl text-sm font-medium border ${isDark ? 'bg-white/10 text-white hover:bg-white/20 border-glass-border' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'}`}>
                                    {t('cancel')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal 2: Create new Client Company Folder */}
            {isAddCompanyModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsAddCompanyModalOpen(false)}></div>
                    <div className={`relative border rounded-2xl p-6 w-full max-w-md shadow-2xl animate-in fade-in zoom-in-95 duration-200 text-right ${isDark ? 'bg-[#1e293b] border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}>
                        <h3 className="text-lg font-bold mb-6">إضافة شركة عميلة جديدة (ملف رقمي جديد)</h3>
                        <form onSubmit={handleCreateCompany} className="space-y-4">
                            <div>
                                <label className="block text-sm mb-2">اسم الشركة (بالعربية)</label>
                                <input
                                    type="text"
                                    required
                                    value={newCompanyForm.companyName}
                                    onChange={(e) => setNewCompanyForm({ ...newCompanyForm, companyName: e.target.value })}
                                    className={`w-full px-4 py-3 border rounded-xl text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none ${isDark ? 'bg-background-dark border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}
                                />
                            </div>

                            <div>
                                <label className="block text-sm mb-2">اسم الشركة (بالانجليزية)</label>
                                <input
                                    type="text"
                                    required
                                    value={newCompanyForm.companyNameEn}
                                    onChange={(e) => setNewCompanyForm({ ...newCompanyForm, companyNameEn: e.target.value })}
                                    className={`w-full px-4 py-3 border rounded-xl text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none ${isDark ? 'bg-background-dark border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}
                                />
                            </div>

                            <div>
                                <label className="block text-sm mb-2">البريد الإلكتروني للعميل</label>
                                <input
                                    type="email"
                                    required
                                    value={newCompanyForm.email}
                                    onChange={(e) => setNewCompanyForm({ ...newCompanyForm, email: e.target.value })}
                                    className={`w-full px-4 py-3 border rounded-xl text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none ${isDark ? 'bg-background-dark border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}
                                />
                            </div>

                            <div>
                                <label className="block text-sm mb-2">رقم جوال العميل</label>
                                <input
                                    type="text"
                                    required
                                    value={newCompanyForm.phone}
                                    onChange={(e) => setNewCompanyForm({ ...newCompanyForm, phone: e.target.value })}
                                    className={`w-full px-4 py-3 border rounded-xl text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none ${isDark ? 'bg-background-dark border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}
                                />
                            </div>

                            <div>
                                <label className="block text-sm mb-2">إسناد وتوكيل الملف لمعقب</label>
                                <select
                                    value={newCompanyForm.assignedTo}
                                    onChange={(e) => setNewCompanyForm({ ...newCompanyForm, assignedTo: e.target.value })}
                                    className={`w-full px-4 py-3 border rounded-xl text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none ${isDark ? 'bg-background-dark border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}
                                >
                                    <option value="">{t('unassigned') || 'غير مسند'}</option>
                                    {employees.map(emp => (
                                        <option key={emp.id} value={emp.id}>{emp.name}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex gap-3 pt-2">
                                <button type="submit" className="flex-1 px-4 py-3 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary-dark transition-all">
                                    {t('add') || 'إضافة'}
                                </button>
                                <button type="button" onClick={() => setIsAddCompanyModalOpen(false)} className={`flex-1 px-4 py-3 rounded-xl text-sm font-medium border ${isDark ? 'bg-white/10 text-white hover:bg-white/20 border-glass-border' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'}`}>
                                    {t('cancel')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal 3: Add new document to company folder */}
            {isAddDocModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsAddDocModalOpen(false)}></div>
                    <div className={`relative border rounded-2xl p-6 w-full max-w-md shadow-2xl animate-in fade-in zoom-in-95 duration-200 text-right ${isDark ? 'bg-[#1e293b] border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}>
                        <h3 className="text-lg font-bold mb-6">إضافة وثيقة رسمية لملف الشركة</h3>
                        <form onSubmit={handleCreateDoc} className="space-y-4">
                            <div>
                                <label className="block text-sm mb-2">نوع الوثيقة</label>
                                <select
                                    value={newDocForm.type}
                                    onChange={(e) => setNewDocForm({ ...newDocForm, type: e.target.value })}
                                    className={`w-full px-4 py-3 border rounded-xl text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none ${isDark ? 'bg-background-dark border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}
                                >
                                    <option value="commercialRegister">السجل التجاري (Commercial Register)</option>
                                    <option value="taxCard">الرقم الضريبي (Tax Card)</option>
                                    <option value="municipalLicense">رخصة البلدية (Municipality License)</option>
                                    <option value="chamberCommerce">الغرفة التجارية (Chamber of Commerce)</option>
                                    <option value="gosiCertificate">شهادة التأمينات (GOSI Certificate)</option>
                                    <option value="civilDefense">رخصة الدفاع المدني (Civil Defense)</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm mb-2">رقم الوثيقة</label>
                                <input
                                    type="text"
                                    required
                                    value={newDocForm.number}
                                    onChange={(e) => setNewDocForm({ ...newDocForm, number: e.target.value })}
                                    className={`w-full px-4 py-3 border rounded-xl text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none ${isDark ? 'bg-background-dark border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}
                                />
                            </div>

                            <div>
                                <label className="block text-sm mb-2">تاريخ الإصدار</label>
                                <input
                                    type="date"
                                    required
                                    value={newDocForm.issueDate}
                                    onChange={(e) => setNewDocForm({ ...newDocForm, issueDate: e.target.value })}
                                    className={`w-full px-4 py-3 border rounded-xl text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none ${isDark ? 'bg-background-dark border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}
                                />
                            </div>

                            <div>
                                <label className="block text-sm mb-2">تاريخ الانتهاء</label>
                                <input
                                    type="date"
                                    required
                                    value={newDocForm.expiryDate}
                                    onChange={(e) => setNewDocForm({ ...newDocForm, expiryDate: e.target.value })}
                                    className={`w-full px-4 py-3 border rounded-xl text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none ${isDark ? 'bg-background-dark border-glass-border text-white' : 'bg-white border-slate-200 text-slate-800'}`}
                                />
                            </div>

                            <div className="flex gap-3 pt-2">
                                <button type="submit" className="flex-1 px-4 py-3 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary-dark transition-all">
                                    إضافة الوثيقة
                                </button>
                                <button type="button" onClick={() => setIsAddDocModalOpen(false)} className={`flex-1 px-4 py-3 rounded-xl text-sm font-medium border ${isDark ? 'bg-white/10 text-white hover:bg-white/20 border-glass-border' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'}`}>
                                    {t('cancel')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CompanyFiles;
