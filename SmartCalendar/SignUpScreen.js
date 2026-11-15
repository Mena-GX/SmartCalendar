
import React, { useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAuth } from './AuthContext';
import SignUpSuccessScreen from './SignUpSuccessScreen';

export default function SignUpScreen({ onBackToLogin }) {
  const { signUp, activateSession, signIn } = useAuth();

  const [signingUp, setSigningUp] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [signupResult, setSignupResult] = useState(null);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleSignUp = async () => {
    if (signingUp) return;

    if (
      !fullName.trim() ||
      !username.trim() ||
      !email.trim() ||
      !password ||
      !confirmPassword
    ) {
      Alert.alert(
        'Missing Information',
        'Please fill in every field.'
      );
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      Alert.alert(
        'Invalid Email',
        'Please enter a valid email address.'
      );
      return;
    }

    if (password.length < 8) {
      Alert.alert(
        'Password Too Short',
        'Use at least 8 characters.'
      );
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert(
        'Passwords Do Not Match',
        'Please check your passwords.'
      );
      return;
    }

    try {
      setSigningUp(true);
      const data = await signUp({
        name: fullName.trim(),
        username: username.trim(),
        email: email.trim(),
        password,
      });
      setSignupResult(data);
      setIsSuccess(true);
    } catch (error) {
      Alert.alert('Sign Up Failed', error.message);
    } finally {
      setSigningUp(false);
    }
  };

  const handleContinueToHome = async () => {
    if (signupResult?.session && signupResult?.user) {
      await activateSession(signupResult.session, signupResult.user);
    } else {
      try {
        await signIn(email.trim(), password);
      } catch (error) {
        Alert.alert(
          'Email Confirmation Required',
          'Please confirm your email address before continuing.',
          [{ text: 'OK', onPress: onBackToLogin }]
        );
      }
    }
  };

  if (isSuccess) {
    return (
      <SignUpSuccessScreen
        email={email.trim()}
        onContinue={handleContinueToHome}
        buttonText="Continue to Home"
      />
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={
          Platform.OS === 'ios' ? 'interactive' : 'on-drag'
        }
        automaticallyAdjustKeyboardInsets={
          Platform.OS === 'ios'
        }
      >
        {/* App Title */}
        <Text style={styles.title}>Smart Calendar</Text>

        {/* Heading */}
        <Text style={styles.subtitle}>
          Create your Account
        </Text>

        {/* Full Name */}
        <TextInput
          style={styles.input}
          placeholder="Full Name"
          placeholderTextColor="#777"
          value={fullName}
          onChangeText={setFullName}
          autoComplete="name"
          autoCapitalize="words"
          returnKeyType="next"
        />

        {/* Username */}
        <TextInput
        style={styles.input}
        placeholder="Username"
        placeholderTextColor="#777"
        value={username}
        onChangeText={setUsername}
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="next"
        />

        {/* Email */}
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor="#777"
          value={email}
          onChangeText={setEmail}
          autoComplete="email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
        />

        {/* Password */}
        <TextInput
          style={styles.input}
          placeholder="Password (at least 8 characters)"
          placeholderTextColor="#777"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
        />

        {/* Confirm Password */}
        <TextInput
          style={styles.input}
          placeholder="Confirm Password"
          placeholderTextColor="#777"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          autoComplete="new-password"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={handleSignUp}
        />

        {/* Sign Up Button */}
        <Pressable
          style={[styles.signUpButton, signingUp && styles.disabled]}
          onPress={handleSignUp}
          disabled={signingUp}
          accessibilityRole="button"
        >
          <Text style={styles.signUpButtonText}>
            {signingUp ? 'Creating Account...' : 'Sign Up'}
          </Text>
        </Pressable>

        {/* Back to Login */}
        <Pressable
          onPress={onBackToLogin}
          style={styles.backToLogin}
          accessibilityRole="button"
        >
          <Text style={styles.backText}>
            Already have an account?{' '}
            <Text style={styles.linkText}>Log In</Text>
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 35,
    paddingVertical: 50,
  },

  title: {
    fontSize: 34,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 15,
    color: '#222',
  },

  subtitle: {
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 30,
    color: '#333',
  },

  input: {
    borderWidth: 1,
    borderColor: '#222',
    backgroundColor: '#EEEEEE',
    padding: 15,
    fontSize: 16,
    marginBottom: 12,
    color: '#222',
  },

  signUpButton: {
    borderWidth: 1,
    borderColor: '#222',
    borderRadius: 25,
    padding: 14,
    alignItems: 'center',
    marginTop: 10,
  },

  disabled: {
    opacity: 0.5,
  },

  signUpButtonText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#222',
  },

  backToLogin: {
    paddingVertical: 18,
    marginTop: 12,
    alignItems: 'center',
  },

  backText: {
    fontSize: 15,
    color: '#444',
    textAlign: 'center',
  },

  linkText: {
    fontWeight: '700',
    textDecorationLine: 'underline',
    color: '#222',
  },
});
