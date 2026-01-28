import React, { useState, useEffect, useMemo } from 'react';
import Papa from 'papaparse';
import { FunnelChart, Funnel, LabelList, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend, LineChart, Line, ComposedChart, Area, Cell } from 'recharts';
import { Users, Calendar as CalendarIcon, DollarSign, Activity, Filter, ChevronDown, ChevronUp, AlertTriangle, Search, Clock, ArrowRight, MapPin, CalendarDays, ChevronLeft, ChevronRight, TrendingUp, HandHeart } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';



// Helper to normalize phone numbers (remove non-digits)
const normalizePhone = (phone) => {
  if (!phone) return '';
  return phone.toString().replace(/\D/g, '');
};

// Helper to parse dates
const parseDate = (dateStr) => {
  if (!dateStr) return null;

  if (dateStr.match(/^[A-Z][a-z]{2}-\d{1,2}$/)) {
    const [month, day] = dateStr.split('-');
    const y = month === 'Dec' ? 2025 : 2026;
    return new Date(`${day} ${month} ${y}`);
  }

  const parts = dateStr.split('/');
  if (parts.length === 3) {
    return new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
  }

  return null;
};

// Helper to parse British Date (DD/MM/YYYY)
const parseBritishDate = (dateStr) => {
  if (!dateStr) return null;
  const parts = dateStr.split('/');
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1; // Months are 0-indexed
    const year = parseInt(parts[2], 10);
    return new Date(year, month, day);
  }
  return null;
};

const getMonthStr = (dateObj) => {
  if (!dateObj || isNaN(dateObj)) return null;
  return dateObj.toLocaleString('default', { month: 'short', year: 'numeric' });
};

// Helper to Parse IC Number for Age & Gender
const parseIC = (ic) => {
  if (!ic) return null;
  const cleanIC = ic.toString().replace(/\D/g, '');
  let finalIC = cleanIC;

  // If 11 digits, means missing leading zero
  if (finalIC.length === 11) {
    finalIC = '0' + finalIC;
  }

  if (finalIC.length !== 12) return null;

  const yearPrefix = parseInt(finalIC.substring(0, 2), 10);
  const lastDigit = parseInt(finalIC.slice(-1), 10);

  // Determine Century (Simple logic: if > 30 assume 1900s, else 2000s based on current 2026 context)
  const currentYear = 2026;
  const century = yearPrefix > (currentYear - 2000) ? 1900 : 2000;
  const birthYear = century + yearPrefix;
  const age = currentYear - birthYear;

  const gender = lastDigit % 2 === 0 ? 'F' : 'M';

  return { age, gender };
};

// Reusable Tab Component
const FilterTabs = ({ label, options, value, onChange, colorCls = "bg-blue-600" }) => (
  <div className="flex flex-col gap-2 w-full">
    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider ml-1">{label}</span>
    <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide no-scrollbar">
      {options.map((opt) => (
        <button
          key={opt}
          onClick={() => onChange(opt)}
          className={`
            px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all border
            ${value === opt
              ? `${colorCls} text-white border-transparent shadow-lg shadow-${colorCls}/20 scale-105`
              : 'bg-slate-800 text-slate-400 border-slate-700 hover:border-slate-600 hover:text-slate-200'}
          `}
        >
          {opt}
        </button>
      ))}
    </div>
  </div>
);

// Branch Color Mapping
const getBranchColor = (branchName) => {
  if (!branchName) return 'bg-slate-600';
  const lower = branchName.toLowerCase();

  if (lower.includes('kepong')) return 'bg-blue-500';
  if (lower.includes('jade hills')) return 'bg-emerald-500';
  if (lower.includes('setiawalk')) return 'bg-purple-500';
  if (lower.includes('sri petaling')) return 'bg-orange-500';
  if (lower.includes('kota damansara')) return 'bg-pink-500';

  return 'bg-slate-500';
};

const getBranchTextColor = (branchName) => {
  if (!branchName) return 'text-slate-200';
  const lower = branchName.toLowerCase();

  if (lower.includes('kepong')) return 'text-blue-200';
  if (lower.includes('jade hills')) return 'text-emerald-200';
  if (lower.includes('setiawalk')) return 'text-purple-200';
  if (lower.includes('sri petaling')) return 'text-orange-200';
  if (lower.includes('kota damansara')) return 'text-pink-200';

  return 'text-white';
};

function App() {
  const [apptData, setApptData] = useState([]);
  const [dailyData, setDailyData] = useState([]);
  const [salesData, setSalesData] = useState([]);
  const [paymentData, setPaymentData] = useState([]);
  const [referralData, setReferralData] = useState([]); // Array { referrerName, refereeList, count }
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedMonth, setSelectedMonth] = useState('Jan 2026');
  const [selectedSource, setSelectedSource] = useState('All');
  const [selectedEnquiry, setSelectedEnquiry] = useState('All');
  const [selectedBranch, setSelectedBranch] = useState('All'); // New Branch Filter

  const [dateFilterMode, setDateFilterMode] = useState('Appointment');

  // Current Date for "Pending" Calculation
  const currentDate = new Date('2026-01-27T00:00:00');

  useEffect(() => {
    const loadFiles = async () => {
      try {
        const [apptRes, dailyRes, salesRes, paymentRes, referralRes] = await Promise.all([
          fetch('/BIG Dental Sales Tracker - Appointment Sheet.csv').then(r => r.text()),
          fetch('/BIG Dental Sales Tracker - Daily Reporting.csv').then(r => r.text()),
          fetch('/BIG Dental Sales Tracker - Sales Detailed Report.csv').then(r => r.text()),
          fetch('/BIG Dental Sales Tracker - Payment Allocation Report.csv').then(r => r.text()),
          fetch('/customer_referral_report.csv').then(r => r.text())
        ]);

        const apptParsed = Papa.parse(apptRes, { header: true, skipEmptyLines: true }).data;
        setApptData(apptParsed);

        const dailyParsed = Papa.parse(dailyRes, { header: false, skipEmptyLines: true }).data;
        const dailyRows = [];
        let startRow = -1;
        for (let i = 0; i < dailyParsed.length; i++) {
          if (dailyParsed[i][1] && dailyParsed[i][1].match(/^[A-Z][a-z]{2}-\d{1,2}$/)) {
            startRow = i; break;
          }
        }
        if (startRow !== -1) {
          for (let i = startRow; i < dailyParsed.length; i++) {
            const row = dailyParsed[i];
            if (!row[1]) continue;

            // Helper to safely parse int
            const pInt = (val) => parseInt(val?.replace(/,/g, '') || 0);

            const totalAppt = pInt(row[9]);
            const whiteningAppt = pInt(row[14]);
            const aaAppt = pInt(row[19]);
            const dentureAppt = pInt(row[24]);
            const generalAppt = Math.max(0, totalAppt - (whiteningAppt + aaAppt + dentureAppt));

            dailyRows.push({
              dateStr: row[1],
              dateObj: parseDate(row[1]),
              adsSpent: parseFloat(row[2]?.replace(/,/g, '') || 0),
              totalLeads: pInt(row[5]),
              adLeads: pInt(row[6]),
              organicLeads: pInt(row[7]),
              whiteningLeads: pInt(row[13]),
              angelAlignerLeads: pInt(row[18]),
              dentureLeads: pInt(row[23]),
              totalAppt: totalAppt,
              whiteningAppt: whiteningAppt,
              aaAppt: aaAppt,
              dentureAppt: dentureAppt,
              generalAppt: generalAppt
            });
          }
        }
        setDailyData(dailyRows);

        const salesParsed = Papa.parse(salesRes, { header: true, skipEmptyLines: true }).data;
        setSalesData(salesParsed);

        const paymentParsed = Papa.parse(paymentRes, { header: true, skipEmptyLines: true }).data;
        setPaymentData(paymentParsed);

        // Process CSV for Referral Report
        const referralParsed = Papa.parse(referralRes, { header: true, skipEmptyLines: true }).data;
        setReferralData(referralParsed);

        setLoading(false);
      } catch (err) {
        console.error("Error loading CSVs", err);
        setLoading(false);
      }
    };

    loadFiles();
  }, []);

  const userProfileMap = useMemo(() => {
    const map = {};
    apptData.forEach(row => {
      const rawPhone = row['Mobile No.'];
      if (!rawPhone) return;
      const phone = normalizePhone(rawPhone);

      if (!map[phone]) {
        map[phone] = {
          source: row['Traffic (Ads / Organic)'] || 'Unknown',
          enquiry: row['Enquiry'] || 'General',
          apptDate: row['Appointment Date']
        };
      }
    });
    return map;
  }, [apptData]);

  const paymentMap = useMemo(() => {
    const map = {};
    paymentData.forEach(row => {
      const so = row['SO #'];
      if (!so) return;
      if (!map[so]) map[so] = [];

      map[so].push({
        item: row['Item'],
        allocation: row['Allocation(MYR)'],
        qty: row['Qty']
      });
    });
    return map;
  }, [paymentData]);

  const filteredData = useMemo(() => {
    const validDaily = dailyData.filter(d => {
      const mStr = getMonthStr(d.dateObj);
      if (!mStr) return false;
      if (selectedMonth !== 'All' && mStr !== selectedMonth) return false;
      return true;
    });

    const validSales = salesData.filter(s => {
      const sDate = parseDate(s['Date']);
      const mStr = getMonthStr(sDate);

      if (selectedMonth !== 'All' && mStr !== selectedMonth) return false;

      const rawPhone = s['Customer Phone'];
      const phone = normalizePhone(rawPhone);
      const profile = userProfileMap[phone] || { source: 'Unknown', enquiry: 'Unknown' };

      if (selectedSource !== 'All' && profile.source !== selectedSource) return false;
      if (selectedEnquiry !== 'All' && profile.enquiry !== selectedEnquiry) return false;

      return true;
    });

    const validAppts = apptData.filter(row => {
      const dateStr = dateFilterMode === 'Appointment' ? row['Appointment Date'] : row['Date'];
      const dObj = parseDate(dateStr);
      const mStr = getMonthStr(dObj);

      if (selectedMonth !== 'All' && mStr !== selectedMonth) return false;

      const source = row['Traffic (Ads / Organic)'] || 'Unknown';
      const enquiry = row['Enquiry'] || 'Unknown';

      if (selectedSource !== 'All' && source !== selectedSource) return false;
      if (selectedEnquiry !== 'All' && enquiry !== selectedEnquiry) return false;

      return row['Appointment Date'];
    });

    return { validDaily, validSales, validAppts };
  }, [dailyData, salesData, apptData, userProfileMap, selectedMonth, selectedSource, selectedEnquiry, dateFilterMode]);

  const stats = useMemo(() => {
    let totalLeads = 0;
    let adsSpent = 0;

    filteredData.validDaily.forEach(d => {
      adsSpent += d.adsSpent;
      if (selectedSource === 'All') {
        if (selectedEnquiry === 'All') totalLeads += d.totalLeads;
        else if (selectedEnquiry === 'Whitening') totalLeads += d.whiteningLeads;
        else if (selectedEnquiry === 'Angel Aligner') totalLeads += d.angelAlignerLeads;
        else if (selectedEnquiry === 'Denture') totalLeads += d.dentureLeads;
        else totalLeads += 0;
      }
      else if (selectedSource === 'Ads') {
        if (selectedEnquiry === 'All') totalLeads += d.adLeads;
        else {
          if (selectedEnquiry === 'Whitening') totalLeads += d.whiteningLeads;
          else if (selectedEnquiry === 'Angel Aligner') totalLeads += d.angelAlignerLeads;
          else if (selectedEnquiry === 'Denture') totalLeads += d.dentureLeads;
        }
      }
      else if (selectedSource === 'Organic') {
        if (selectedEnquiry === 'All') totalLeads += d.organicLeads;
      }
    });

    const appointments = filteredData.validAppts.length;

    const pendingAppointmentsKPICount = filteredData.validAppts.reduce((acc, row) => {
      const d = parseDate(row['Appointment Date']);
      if (d && d.setHours(0, 0, 0, 0) > currentDate.setHours(0, 0, 0, 0)) {
        return acc + 1;
      }
      return acc;
    }, 0);

    let revenue = 0;
    let phoneSpend = {};
    const uniqueCustomers = new Set();

    filteredData.validSales.forEach(s => {
      const nettStr = s['Nett'] || '0';
      const val = parseFloat(nettStr.replace(/,/g, '').replace(/[()]/g, ''));

      const rawPhone = s['Customer Phone'];
      if (!rawPhone) return;
      const phone = normalizePhone(rawPhone);

      if (!isNaN(val) && val !== 0) {
        revenue += val;
      }

      if (val > 0) uniqueCustomers.add(phone);

      // Identify customer demographic
      let demographic = null;
      const ic = s['Identification #'];
      if (ic) {
        demographic = parseIC(ic);
      }

      if (!phoneSpend[phone]) {
        const profile = userProfileMap[phone] || { source: 'Unknown', enquiry: 'Unknown' };
        phoneSpend[phone] = {
          phone: rawPhone,
          customer: s['Customer'],
          source: profile.source,
          enquiry: profile.enquiry,
          demographic: demographic,
          total: 0,
          transactions: []
        };
      }
      if (!isNaN(val)) phoneSpend[phone].total += val;

      const soNum = s['SO #'];
      const items = paymentMap[soNum] || [];

      phoneSpend[phone].transactions.push({
        date: s['Date'],
        so: soNum,
        amount: val,
        notes: s['Sales Notes'],
        items: items
      });
    });

    const convertedSalesCount = uniqueCustomers.size;
    const customerList = Object.values(phoneSpend)
      .filter(c => c.total > 0)
      .sort((a, b) => b.total - a.total);

    const funnel = [
      { "value": totalLeads, "name": "Leads", "fill": "#3b82f6" },
      { "value": appointments, "name": "Appointments", "fill": "#8b5cf6" },
      { "value": convertedSalesCount, "name": "Converted", "fill": "#10b981" }
    ];

    return { totalLeads, appointments, pendingAppointmentsKPICount, convertedSalesCount, revenue, adsSpent, funnel, customerList };
  }, [filteredData, userProfileMap, selectedSource, selectedEnquiry, paymentMap]);

  // Calendar Logic
  const calendarData = useMemo(() => {
    let targetMonth = 0; // 0-11
    let targetYear = 0;

    if (selectedMonth === 'All') {
      targetMonth = 0; // Jan
      targetYear = 2026;
    } else {
      const d = new Date(selectedMonth);
      targetMonth = d.getMonth();
      targetYear = d.getFullYear();
    }

    const events = apptData.filter(row => {
      const d = parseDate(row['Appointment Date']);
      if (!d) return false;

      const source = row['Traffic (Ads / Organic)'] || 'Unknown';
      const enquiry = row['Enquiry'] || 'Unknown';

      if (selectedSource !== 'All' && source !== selectedSource) return false;
      if (selectedEnquiry !== 'All' && enquiry !== selectedEnquiry) return false;
      if (selectedBranch !== 'All' && (!row['BIG Dental Outlet'] || !row['BIG Dental Outlet'].includes(selectedBranch))) return false;

      if (d.getMonth() !== targetMonth || d.getFullYear() !== targetYear) return false;

      if (d.setHours(0, 0, 0, 0) <= currentDate.setHours(0, 0, 0, 0)) return false;

      return true;
    }).map(row => ({
      date: parseDate(row['Appointment Date']),
      branch: row['BIG Dental Outlet'] || 'Unknown',
      enquiry: row['Enquiry'] || 'General',
      phone: row['Mobile No.']
    }));

    // Calculate Breakdowns
    const branchCounts = {};
    const enquiryCounts = {};

    events.forEach(e => {
      const b = e.branch.replace(/BDG\d+ /i, '');
      branchCounts[b] = (branchCounts[b] || 0) + 1;
      enquiryCounts[e.enquiry] = (enquiryCounts[e.enquiry] || 0) + 1;
    });

    return { events, targetMonth, targetYear, branchCounts, enquiryCounts };
  }, [apptData, selectedMonth, selectedSource, selectedEnquiry, selectedBranch]);

  const filterOptions = useMemo(() => {
    const months = new Set();
    const sources = new Set(['Ads', 'Organic']);
    const enquiries = new Set();
    const branches = new Set();

    dailyData.forEach(d => {
      const m = getMonthStr(d.dateObj);
      if (m) months.add(m);
    });
    apptData.forEach(r => {
      if (r['Enquiry']) enquiries.add(r['Enquiry']);
      const src = r['Traffic (Ads / Organic)'];
      if (src) sources.add(src);

      const b = r['BIG Dental Outlet'];
      if (b) {
        branches.add(b.includes('Kepong') ? 'Kepong' :
          b.includes('Jade Hills') ? 'Jade Hills' :
            b.includes('Setiawalk') ? 'Setiawalk' :
              b.includes('Sri Petaling') ? 'Sri Petaling' :
                b.includes('Kota Damansara') ? 'Kota Damansara' : b);
      }
    });

    sources.add('Unknown');

    return {
      months: Array.from(months).sort((a, b) => new Date(a) - new Date(b)),
      sources: ['All', ...Array.from(sources)],
      enquiries: ['All', ...Array.from(enquiries)],
      branches: ['All', ...Array.from(branches)]
    };
  }, [dailyData, apptData]);

  // Marketing & Daily Performance Logic
  const dailyPerformance = useMemo(() => {
    // Prepare data for Daily Charts (Ads Spent vs Appointments)
    const data = filteredData.validDaily.map(d => ({
      date: d.dateStr.split('-')[0] + '-' + d.dateStr.split('-')[1],
      adsSpent: d.adsSpent,
      appointments: d.totalAppt,
      leads: d.totalLeads
    }));

    // Weekly Aggregation
    const weeklyData = [];
    let currentWeek = {
      name: 'Week 1',
      appointments: 0,
      whitening: 0,
      angelAligner: 0,
      denture: 0,
      general: 0,
      count: 0
    };

    filteredData.validDaily.forEach((d, index) => {
      currentWeek.appointments += d.totalAppt;
      currentWeek.whitening += d.whiteningAppt;
      currentWeek.angelAligner += d.aaAppt;
      currentWeek.denture += d.dentureAppt;
      currentWeek.general += d.generalAppt;
      currentWeek.count++;

      if (currentWeek.count === 7 || index === filteredData.validDaily.length - 1) {
        weeklyData.push({ ...currentWeek });
        currentWeek = {
          name: `Week ${weeklyData.length + 1}`,
          appointments: 0,
          whitening: 0,
          angelAligner: 0,
          denture: 0,
          general: 0,
          count: 0
        };
      }
    });

    return { daily: data, weekly: weeklyData };
  }, [filteredData.validDaily]);

  // Updated Referral Logic
  const referralStats = useMemo(() => {
    if (!referralData || referralData.length === 0) return { referrers: [], weekly: [] };

    const referrerMap = {};
    const weeklyMap = {};

    referralData.forEach(row => {
      // Find referrer key: "Referrer", "Referred By", etc.
      const referrer = row['Referrer'] || row['Referred By'] || row['Referrer Name'] || 'Unknown';
      const referee = row['Customer Name'] || row['Name'] || 'Unknown';
      const dateStr = row['Date Created'] || row['Date'] || null;

      if (referrer === 'Unknown' || referrer === '-') return; // Skip if no referrer

      if (!referrerMap[referrer]) {
        referrerMap[referrer] = { name: referrer, count: 0, referees: [] };
      }
      referrerMap[referrer].count++;
      referrerMap[referrer].referees.push(referee);

      // Weekly Logic if Date exists
      if (dateStr) {
        // Use helper parser for standard DD/MM/YYYY text
        let d = parseBritishDate(dateStr);
        if (!d || isNaN(d)) {
          // Try generic date parse
          d = new Date(dateStr);
        }

        if (d && !isNaN(d)) {
          // Group by week start
          const tempD = new Date(d);
          tempD.setHours(0, 0, 0, 0);
          const day = tempD.getDay();
          const diff = tempD.getDate() - day; // Adjust to Sunday
          tempD.setDate(diff);

          const weekKey = `${tempD.getDate()}/${tempD.getMonth() + 1}`;

          if (!weeklyMap[weekKey]) weeklyMap[weekKey] = 0;
          weeklyMap[weekKey]++;
        }
      }
    });

    // Sort Top Referrers
    const topReferrers = Object.values(referrerMap).sort((a, b) => b.count - a.count).slice(0, 10);

    const weeklyStats = Object.keys(weeklyMap).map(k => ({
      name: k,
      referrals: weeklyMap[k]
    })).sort((a, b) => {
      const [d1, m1] = a.name.split('/');
      const [d2, m2] = b.name.split('/');
      // Assuming current year context or similar year
      return (parseInt(m1) * 31 + parseInt(d1)) - (parseInt(m2) * 31 + parseInt(d2));
    });

    return { referrers: topReferrers, weekly: weeklyStats };
  }, [referralData]);

  const CustomerRow = ({ customer }) => {
    const [expanded, setExpanded] = useState(false);
    return (
      <>
        <tr
          onClick={() => setExpanded(!expanded)}
          className="hover:bg-slate-700/50 transition-colors cursor-pointer border-b border-slate-700/50 group"
        >
          <td className="p-3">
            <div className="flex items-center gap-2">
              {expanded ? <ChevronUp size={16} className="text-slate-500" /> : <ChevronDown size={16} className="text-slate-500" />}
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-200 text-sm">{customer.customer}</span>
                  {customer.demographic && (
                    <div className="flex gap-1">
                      <span className={`text-[10px] px-1.5 rounded font-bold ${customer.demographic.gender === 'M' ? 'bg-blue-900 text-blue-300' : 'bg-pink-900 text-pink-300'}`}>
                        {customer.demographic.age}
                      </span>
                      <span className={`text-[10px] px-1.5 rounded font-bold ${customer.demographic.gender === 'M' ? 'bg-blue-900 text-blue-300' : 'bg-pink-900 text-pink-300'}`}>
                        {customer.demographic.gender}
                      </span>
                    </div>
                  )}
                </div>
                <div className="text-xs text-slate-500 font-mono">{customer.phone}</div>
              </div>
            </div>
          </td>
          <td className="p-3">
            <span className={`px-2 py-1 rounded-full text-xs font-medium border ${customer.source === 'Ads' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' : 'bg-slate-700/50 text-slate-300 border-slate-600'}`}>
              {customer.source}
            </span>
          </td>
          <td className="p-3 text-slate-300 text-xs">
            {customer.enquiry.length > 20 ? customer.enquiry.substring(0, 20) + '...' : customer.enquiry}
          </td>
          <td className="p-3 text-right font-bold text-emerald-400 font-mono">
            RM{customer.total.toLocaleString()}
          </td>
        </tr>
        <AnimatePresence>
          {expanded && (
            <tr>
              <td colSpan="4" className="p-0 bg-slate-800/50">
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden border-b border-slate-700/50"
                >
                  <div className="p-4 pl-12 bg-slate-900/30 inset-shadow-sm">
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Transaction History</p>
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="text-slate-500 border-b border-slate-700/50">
                          <th className="pb-2 font-medium w-24">Date</th>
                          <th className="pb-2 font-medium w-32">SO Number</th>
                          <th className="pb-2 font-medium">Breakdown</th>
                          <th className="pb-2 font-medium text-right w-24">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-700/30">
                        {customer.transactions.map((t, idx) => (
                          <tr key={idx} className="text-slate-300 hover:bg-slate-800/30">
                            <td className="py-3 align-top">{t.date}</td>
                            <td className="py-3 font-mono text-slate-400 align-top">{t.so}</td>
                            <td className="py-3 align-top">
                              {t.items && t.items.length > 0 ? (
                                <div className="space-y-1">
                                  {t.items.map((item, i) => (
                                    <div key={i} className="flex justify-between text-slate-400 text-[11px] border-b border-dashed border-slate-700/50 pb-1 last:border-0">
                                      <span className="font-medium text-slate-300">{item.item}</span>
                                      <span className="text-slate-500">x{item.qty}</span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-slate-500 italic text-[11px]">{t.notes !== '-' ? t.notes : 'No details'}</span>
                              )}
                            </td>
                            <td className="py-3 text-right font-mono text-emerald-500 align-top">
                              RM{t.amount.toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </motion.div>
              </td>
            </tr>
          )}
        </AnimatePresence>
      </>
    );
  };

  const StatCard = ({ title, value, sub, icon: Icon, color, highlight = false }) => (
    <div className={`bg-slate-800 p-6 rounded-xl border ${highlight ? 'border-amber-500/50 ring-1 ring-amber-500/20' : 'border-slate-700'} shadow-xl relative overflow-hidden group hover:border-slate-600 transition-colors h-full`}>
      <div className={`absolute top-0 right-0 p-3 opacity-10 group-hover:opacity-20 transition-opacity ${color.replace('text-', 'bg-')}`}>
        <Icon size={60} />
      </div>
      <div className="flex flex-col relative z-10 h-full justify-between">
        <div>
          <div className="flex justify-between items-start mb-2">
            <p className="text-slate-400 text-sm font-medium">{title}</p>
            <div className={`p-2 rounded-lg bg-opacity-20 ${color}`}>
              <Icon className={`w-5 h-5 ${color.replace('bg-', 'text-')}`} />
            </div>
          </div>
          <h3 className="text-3xl font-bold text-white mb-1">{value}</h3>
        </div>
        {sub && <p className="text-slate-500 text-xs mt-2">{sub}</p>}
      </div>
    </div>
  );

  // Calendar Component
  const MonthView = ({ events, month, year }) => {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startDay = new Date(year, month, 1).getDay(); // 0 is Sunday

    const days = [];

    // Empty slots
    for (let i = 0; i < startDay; i++) {
      days.push(<div key={`empty-${i}`} className="bg-slate-800/30 border border-slate-700/50 min-h-[120px]"></div>);
    }

    // Days
    for (let d = 1; d <= daysInMonth; d++) {
      const currentData = events.filter(e => e.date.getDate() === d);
      const isToday = currentDate.getDate() === d && currentDate.getMonth() === month && currentDate.getFullYear() === year;

      days.push(
        <div key={d} className={`bg-slate-800 border border-slate-700/50 min-h-[120px] p-2 hover:bg-slate-700/30 transition-colors relative ${isToday ? 'ring-1 ring-blue-500 inset-shadow-blue' : ''}`}>
          <span className={`text-sm font-bold ${isToday ? 'text-blue-400' : 'text-slate-400'} block mb-2`}>{d}</span>
          <div className="flex flex-col gap-1.5 overflow-y-auto max-h-[100px] custom-scrollbar">
            {currentData.map((evt, idx) => (
              <div key={idx} className={`text-[10px] rounded px-1.5 py-1 ${getBranchColor(evt.branch)} text-white shadow-sm flex flex-col`}>
                <span className="font-bold truncate opacity-90">{evt.enquiry}</span>
                <span className="text-[9px] opacity-75 truncate">{evt.branch.replace(/BDG\d+ /, '')}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="w-full">
        <div className="grid grid-cols-7 text-center mb-2">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
            <div key={d} className="text-slate-500 text-xs font-bold uppercase tracking-wider py-2">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days}
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center">
      <div className="text-center">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
        <p className="text-slate-400 animate-pulse">Loading Dataset...</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-900 font-sans selection:bg-blue-500/30">

      {/* Sticky Top Bar for Global Filters */}
      <div className="sticky top-0 z-50 bg-slate-950/90 backdrop-blur-md border-b border-slate-800 shadow-xl">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-3 space-y-3">
          {/* Row 1: Title & Financial Period */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 shrink-0">
              <div className="p-2 bg-blue-600 rounded-lg shadow-lg shadow-blue-900/20">
                <CalendarIcon size={20} className="text-white" />
              </div>
              <h1 className="text-lg font-bold text-slate-100 hidden lg:block">Sales Funnel</h1>
            </div>

            <div className="w-full overflow-x-auto no-scrollbar">
              <FilterTabs
                label="Financial Period"
                options={['All', ...filterOptions.months]}
                value={selectedMonth}
                onChange={setSelectedMonth}
                colorCls="bg-blue-600"
              />
            </div>
          </div>

          {/* Row 2: Enquiry Type (Pinned) */}
          <div className="w-full overflow-x-auto no-scrollbar border-t border-slate-800/50 pt-2">
            <FilterTabs
              label="Enquiry Type"
              options={filterOptions.enquiries}
              value={selectedEnquiry}
              onChange={setSelectedEnquiry}
              colorCls="bg-emerald-600"
            />
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto space-y-8 p-4 md:p-8 pt-6 text-slate-100">

        {/* Header Content */}
        <div className="flex flex-col gap-6">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 pb-2">
            <div>
              <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-400 via-purple-400 to-emerald-400 bg-clip-text text-transparent">
                Dashboard Overview
              </h1>
              <p className="text-slate-400 text-sm mt-2 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 relative"><span className="absolute inset-0 rounded-full bg-emerald-500 animate-ping opacity-75"></span></span>
                Live Data from POS & Appt Sheet
              </p>
            </div>
          </div>

          {/* Secondary Filters Area */}
          <div className="bg-slate-800/50 p-6 rounded-xl border border-slate-700/50 backdrop-blur-sm space-y-6">
            <div className="flex items-center gap-2 mb-2 text-slate-100 font-bold border-b border-slate-700/50 pb-2">
              <Filter size={18} className="text-blue-400" />
              <span>Segment Filters</span>
            </div>

            <div>
              <FilterTabs
                label="Traffic Source"
                options={filterOptions.sources}
                value={selectedSource}
                onChange={setSelectedSource}
                colorCls="bg-purple-600"
              />
            </div>

            {/* Alerts */}
            {selectedSource === 'Ads' && stats.adsSpent === 0 && selectedMonth !== 'All' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                className="bg-amber-950/40 border border-amber-900/50 p-3 rounded-lg flex items-center gap-3 text-amber-200 text-sm"
              >
                <AlertTriangle className="shrink-0 text-amber-500" size={16} />
                <span>No Ad Spend recorded for <span className="font-bold underline">{selectedMonth}</span>. ROAS metrics will be hidden.</span>
              </motion.div>
            )}

            {stats.totalLeads === 0 && selectedEnquiry !== 'All' && ['Denture', 'Whitening', 'Angel Aligner'].indexOf(selectedEnquiry) === -1 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                className="bg-blue-950/40 border border-blue-900/50 p-3 rounded-lg flex items-center gap-3 text-blue-200 text-sm"
              >
                <Activity className="shrink-0 text-blue-500" size={16} />
                <span>"Scaling" and other general leads are not explicitly categorized in Daily Reporting. '0' is expected.</span>
              </motion.div>
            )}
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard
            title="Total Leads"
            value={stats.totalLeads.toLocaleString()}
            sub={selectedSource === 'Ads' && stats.adsSpent > 0 ? `CPL: RM${(stats.adsSpent / (stats.totalLeads || 1)).toFixed(2)}` : "Top of Funnel"}
            icon={Users}
            color="bg-blue-500 text-blue-400"
          />
          <StatCard
            title="Appointments Booked"
            value={stats.appointments.toLocaleString()}
            sub={`${((stats.appointments / (stats.totalLeads || 1)) * 100).toFixed(1)}% Conversion Rate`}
            icon={CalendarIcon}
            color="bg-purple-500 text-purple-400"
          />
          <StatCard
            title="Paying Customers"
            value={stats.convertedSalesCount.toLocaleString()}
            sub={`${((stats.convertedSalesCount / (stats.appointments || 1)) * 100).toFixed(1)}% of Appointments`}
            icon={Activity}
            color="bg-emerald-500 text-emerald-400"
          />
          <StatCard
            title="Realized Revenue"
            value={`RM${stats.revenue.toLocaleString()}`}
            sub={selectedSource === 'Ads' && stats.adsSpent > 0 ? `ROAS: ${(stats.revenue / stats.adsSpent).toFixed(2)}x` : "Total Sales Value"}
            icon={DollarSign}
            color="bg-amber-500 text-amber-400"
          />
          <StatCard
            title="Pending Appointments"
            value={stats.pendingAppointmentsKPICount.toLocaleString()}
            sub="Future Bookings (Unrealized)"
            icon={Clock}
            color="bg-cyan-500 text-cyan-400"
            highlight={true}
          />
        </div>

        {/* Main Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 h-[600px] lg:h-[650px]">
          {/* Left Col: Funnel */}
          <div className="lg:col-span-12 xl:col-span-5 bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl flex flex-col">
            <h2 className="text-lg font-bold mb-4 text-white flex items-center gap-2">
              <div className="bg-blue-500 p-1.5 rounded-lg"><Filter size={16} className="text-white" /></div>
              Conversion Funnel
            </h2>
            <div className="flex-1 w-full min-h-0">
              <ResponsiveContainer width="100%" height="100%">
                <FunnelChart>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc', borderRadius: '8px' }}
                    itemStyle={{ color: '#fff', fontWeight: '600' }}
                    separator=": "
                  />
                  <Funnel
                    data={stats.funnel}
                    dataKey="value"
                    isAnimationActive
                  >
                    <LabelList position="right" fill="#94a3b8" stroke="none" dataKey="name" />
                    <LabelList position="inside" fill="#fff" stroke="none" dataKey="value" style={{ fontWeight: 'bold', fontSize: '14px' }} />
                  </Funnel>
                </FunnelChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Right Col: Transactions */}
          <div className="lg:col-span-12 xl:col-span-7 bg-slate-800 p-0 rounded-xl border border-slate-700 shadow-xl flex flex-col overflow-hidden">

            <div className="p-6 border-b border-slate-700 bg-slate-800/50 backdrop-blur">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div className="bg-emerald-500 p-1.5 rounded-lg"><DollarSign size={16} className="text-white" /></div>
                  <div>
                    <h2 className="text-lg font-bold text-white">Sales Transactions</h2>
                    <p className="text-xs text-slate-400">{stats.customerList.length} Customers Found</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm text-slate-400">Total Revenue</p>
                  <p className="text-2xl font-bold text-emerald-400 font-mono tracking-tight">RM{stats.revenue.toLocaleString()}</p>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar">
              <table className="w-full text-left border-collapse">
                <thead className="text-slate-400 text-xs font-semibold uppercase tracking-wider bg-slate-900/50 sticky top-0 backdrop-blur-md z-10">
                  <tr>
                    <th className="p-3 pl-4">Customer Details</th>
                    <th className="p-3">Source</th>
                    <th className="p-3">Primary Interest</th>
                    <th className="p-3 pr-4 text-right">Total Spent</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-slate-700/50">
                  {stats.customerList.length > 0 ? (
                    stats.customerList.map((customer, idx) => (
                      <CustomerRow key={idx} customer={customer} />
                    ))
                  ) : (
                    <tr>
                      <td colSpan="4" className="p-12 text-center text-slate-500 flex flex-col items-center justify-center gap-3">
                        <Search size={40} className="opacity-20" />
                        <p>No transaction data found matching these filters.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Pending Appointments Calendar */}
        <div className="bg-slate-800 p-0 rounded-xl border border-slate-700 shadow-xl overflow-hidden mt-8">
          <div className="p-6 border-b border-slate-700 bg-slate-800/50 backdrop-blur flex flex-col gap-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div className="flex items-center gap-3">
                <div className="bg-cyan-500 p-1.5 rounded-lg"><CalendarDays size={16} className="text-white" /></div>
                <div>
                  <h2 className="text-lg font-bold text-white">Pending Appointments Calendar</h2>
                  <p className="text-xs text-slate-400 mb-1">
                    Viewing {calendarData.events.length} future bookings for {new Date(calendarData.targetYear, calendarData.targetMonth).toLocaleString('default', { month: 'long', year: 'numeric' })}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mr-1 pt-0.5">Summary:</span>
                    {Object.entries(calendarData.branchCounts).map(([branch, count], i) => (
                      <span key={i} className="px-2 py-0.5 rounded bg-slate-700/50 text-slate-300 text-[10px] border border-slate-600">
                        {branch}: <span className="text-white font-bold">{count}</span>
                      </span>
                    ))}
                    <div className="w-px h-4 bg-slate-700 mx-1"></div>
                    {Object.entries(calendarData.enquiryCounts).map(([enquiry, count], i) => (
                      <span key={i} className="px-2 py-0.5 rounded bg-slate-700/50 text-slate-300 text-[10px] border border-slate-600">
                        {enquiry}: <span className="text-cyan-400 font-bold">{count}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Legend */}
              <div className="flex flex-wrap gap-2 text-[10px]">
                <span className="px-2 py-1 bg-blue-500 rounded text-white font-medium">Kepong</span>
                <span className="px-2 py-1 bg-emerald-500 rounded text-white font-medium">Jade Hills</span>
                <span className="px-2 py-1 bg-purple-500 rounded text-white font-medium">Setiawalk</span>
                <span className="px-2 py-1 bg-orange-500 rounded text-white font-medium">Sri Petaling</span>
                <span className="px-2 py-1 bg-pink-500 rounded text-white font-medium">Kota Damansara</span>
              </div>
            </div>

            {/* Branch Filter within Calendar */}
            <div>
              <FilterTabs
                label="Filter Calendar by Branch"
                options={filterOptions.branches}
                value={selectedBranch}
                onChange={setSelectedBranch}
                colorCls="bg-cyan-600"
              />
            </div>
          </div>

          <div className="p-6">
            <MonthView
              events={calendarData.events}
              month={calendarData.targetMonth}
              year={calendarData.targetYear}
            />
          </div>
        </div>

        {/* Marketing & Appointments Performance */}
        <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl overflow-hidden mt-8">
          <h2 className="text-lg font-bold mb-6 text-white flex items-center gap-2">
            <div className="bg-rose-500 p-1.5 rounded-lg"><TrendingUp size={16} className="text-white" /></div>
            Marketing Efficiency & Appointment Volume
          </h2>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Daily Appointments Chart (Dual Axis) */}
            <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-800">
              <h3 className="text-sm font-semibold text-slate-400 mb-4 ml-2">Daily Appointments vs Ad Spend</h3>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={dailyPerformance.daily}>
                    <defs>
                      <linearGradient id="colorAppts" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.8} />
                        <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={10} />

                    {/* Left Axis: Ads Spent */}
                    <YAxis yAxisId="left" stroke="#f59e0b" fontSize={10} label={{ value: 'Ad Spend (RM)', angle: -90, position: 'insideLeft', fill: '#f59e0b', fontSize: 10 }} />

                    {/* Right Axis: Appointments */}
                    <YAxis yAxisId="right" orientation="right" stroke="#8b5cf6" fontSize={10} label={{ value: 'Appts', angle: 90, position: 'insideRight', fill: '#8b5cf6', fontSize: 10 }} />

                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }}
                      itemStyle={{ color: '#fff' }}
                    />
                    <Legend />

                    <Area yAxisId="right" type="monotone" dataKey="appointments" name="Appointments" stroke="#8b5cf6" fillOpacity={1} fill="url(#colorAppts)" />
                    <Line yAxisId="left" type="monotone" dataKey="adsSpent" name="Ads Spent (RM)" stroke="#f59e0b" dot={false} strokeWidth={2} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Weekly Appointments Chart (Stacked) */}
            <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-800">
              <h3 className="text-sm font-semibold text-slate-400 mb-4 ml-2">Weekly Appointments Breakdown by Type</h3>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailyPerformance.weekly}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                    <YAxis stroke="#94a3b8" fontSize={10} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }}
                      cursor={{ fill: '#334155', opacity: 0.2 }}
                    />
                    <Legend />
                    <Bar dataKey="whitening" stackId="a" name="Whitening" fill="#22d3ee" />
                    <Bar dataKey="angelAligner" stackId="a" name="Angel Aligner" fill="#e879f9" />
                    <Bar dataKey="denture" stackId="a" name="Denture" fill="#fb923c" />
                    <Bar dataKey="general" stackId="a" name="Scaling/General" fill="#34d399" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>

        {/* Customer Referral Report Section */}
        <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl overflow-hidden mt-8">
          <h2 className="text-lg font-bold mb-6 text-white flex items-center gap-2">
            <div className="bg-teal-500 p-1.5 rounded-lg"><HandHeart size={16} className="text-white" /></div>
            Customer Referral Intelligence
          </h2>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Top Referrers List */}
            <div className="bg-slate-900/50 p-0 rounded-xl border border-slate-800 overflow-hidden flex flex-col h-[400px]">
              <div className="p-4 border-b border-slate-800 bg-slate-800/50">
                <h3 className="text-sm font-semibold text-teal-400">Top Referrers (Champions)</h3>
              </div>
              <div className="flex-1 overflow-y-auto custom-scrollbar p-0">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase bg-slate-800 text-slate-500 font-semibold sticky top-0">
                    <tr>
                      <th className="px-4 py-2">Referrer Name</th>
                      <th className="px-4 py-2 text-center">Referees</th>
                      <th className="px-4 py-2 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {referralStats.referrers.length > 0 ? (
                      referralStats.referrers.map((r, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/50 transition-colors">
                          <td className="px-4 py-3 font-medium text-slate-200">
                            <div className="flex items-center gap-2">
                              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${idx < 3 ? 'bg-amber-500 text-slate-900' : 'bg-slate-700 text-slate-400'}`}>
                                {idx + 1}
                              </div>
                              {r.name}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span className="px-2 py-1 rounded-full bg-teal-900 text-teal-300 font-bold text-xs">{r.count}</span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="text-[10px] text-slate-500 max-w-[150px] truncate ml-auto">
                              Last: {r.referees[r.referees.length - 1]}
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="3" className="p-8 text-center text-slate-500 italic">No referral data found.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Weekly Referral Performance Chart */}
            <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-800 h-[400px]">
              <div className="mb-4 ml-2">
                <h3 className="text-sm font-semibold text-teal-400">Weekly Referee Acquisition</h3>
                <p className="text-xs text-slate-500">Volume of new customers from referral program</p>
              </div>
              <div className="h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={referralStats.weekly}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                    <YAxis stroke="#94a3b8" fontSize={10} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }}
                      cursor={{ fill: '#334155', opacity: 0.2 }}
                    />
                    <Bar dataKey="referrals" name="New Referees" fill="#14b8a6" radius={[4, 4, 0, 0]}>
                      <LabelList dataKey="referrals" position="top" fill="#2dd4bf" fontSize={12} fontWeight="bold" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

export default App;
