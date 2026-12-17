import 'package:flutter/material.dart';
import 'services/api_client.dart';

void main() {
  runApp(const SmartWorkshopCustomerApp());
}

class SmartWorkshopCustomerApp extends StatelessWidget {
  const SmartWorkshopCustomerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'الورشة الذكية - بوابة العميل',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF2563EB)),
        useMaterial3: true,
      ),
      home: const Directionality(
        textDirection: TextDirection.rtl,
        child: CustomerOtpHomePage(),
      ),
    );
  }
}

class CustomerOtpHomePage extends StatefulWidget {
  const CustomerOtpHomePage({super.key});

  @override
  State<CustomerOtpHomePage> createState() => _CustomerOtpHomePageState();
}

class _CustomerOtpHomePageState extends State<CustomerOtpHomePage> {
  final api = CustomerApiClient();
  final phoneCtrl = TextEditingController(text: '0559988776');
  final otpCtrl = TextEditingController(text: '123456');
  bool otpSent = false;
  Map<String, dynamic>? dashboard;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('بوابة العميل الذكية')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: dashboard == null
            ? Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  TextField(
                    controller: phoneCtrl,
                    decoration: const InputDecoration(labelText: 'رقم الجوال', border: OutlineInputBorder()),
                  ),
                  const SizedBox(height: 12),
                  if (otpSent)
                    TextField(
                      controller: otpCtrl,
                      decoration: const InputDecoration(labelText: 'رمز التحقق OTP', border: OutlineInputBorder()),
                    ),
                  const SizedBox(height: 16),
                  ElevatedButton(
                    onPressed: () async {
                      if (!otpSent) {
                        final ok = await api.requestOtp(phoneCtrl.text);
                        if (ok) setState(() => otpSent = true);
                      } else {
                        final ok = await api.verifyOtp(phoneCtrl.text, otpCtrl.text);
                        if (ok) {
                          final data = await api.getDashboard();
                          setState(() => dashboard = data);
                        }
                      }
                    },
                    child: Text(otpSent ? 'دخول' : 'إرسال رمز التحقق'),
                  ),
                ],
              )
            : ListView(
                children: [
                  Text('مرحباً ${dashboard!['customer']['name']}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 12),
                  ...((dashboard!['workOrders'] as List).map((wo) => Card(
                        child: ListTile(
                          title: Text('${wo['vehicle']['make']} ${wo['vehicle']['model']} (${wo['vehicle']['plateNumber']})'),
                          subtitle: Text('الحالة: ${wo['status']} — ${wo['workOrderNo']}'),
                        ),
                      ))),
                ],
              ),
      ),
    );
  }
}
